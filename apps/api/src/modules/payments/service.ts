import { and, count, desc, eq, gte, ilike, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { Paginated, PaymentDetail, PaymentInput, PaymentListQuery, PaymentRow, PaymentUpdateInput } from "@taggify/shared";
import { db, type DbOrTx } from "../../db/client.js";
import { agencies, payments } from "../../db/schema.js";
import { diff, writeAudit, type Actor } from "../../lib/audit.js";
import { money, paymentAllocated, paymentUnallocated } from "../../lib/balances.js";
import { nextCode } from "../../lib/codes.js";
import { badRequest, conflict, notFound, unprocessable } from "../../lib/errors.js";
import { offsetOf, orderBy } from "../../lib/list.js";
import { allocateWithinTx, listAllocationsFor } from "../allocations/service.js";

const paymentSelect = {
  p: payments,
  agencyName: agencies.name,
  allocated: paymentAllocated,
  unallocated: paymentUnallocated,
};

type Joined = { p: typeof payments.$inferSelect; agencyName: string; allocated: string; unallocated: string };

export function toPaymentRow(r: Joined): PaymentRow {
  const { p } = r;
  return {
    id: p.id,
    code: p.code,
    agencyId: p.agencyId,
    agencyName: r.agencyName,
    paymentDate: p.paymentDate,
    amountReceived: money(p.amountReceived),
    paymentMode: p.paymentMode,
    bankAccount: p.bankAccount,
    utr: p.utr,
    remarks: p.remarks,
    status: p.status,
    cancelReason: p.cancelReason,
    allocatedAmount: money(r.allocated),
    unallocatedAmount: money(r.unallocated),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function baseQuery(dbx: DbOrTx) {
  return dbx.select(paymentSelect).from(payments).innerJoin(agencies, eq(agencies.id, payments.agencyId));
}

const sortColumns = {
  paymentDate: payments.paymentDate,
  code: payments.code,
  agency: agencies.name,
  amountReceived: payments.amountReceived,
  unallocated: paymentUnallocated,
  paymentMode: payments.paymentMode,
  createdAt: payments.createdAt,
};

export async function listPayments(query: PaymentListQuery): Promise<Paginated<PaymentRow>> {
  const conditions: SQL[] = [eq(payments.status, query.status ?? "active")];
  if (query.q) {
    conditions.push(
      or(ilike(payments.code, `%${query.q}%`), ilike(agencies.name, `%${query.q}%`), ilike(payments.utr, `%${query.q}%`))!,
    );
  }
  if (query.agencyId) conditions.push(eq(payments.agencyId, query.agencyId));
  if (query.withUnallocated) conditions.push(sql`${paymentUnallocated} > 0`);
  if (query.dateFrom) conditions.push(gte(payments.paymentDate, query.dateFrom));
  if (query.dateTo) conditions.push(lte(payments.paymentDate, query.dateTo));
  const where = and(...conditions);

  const [rows, [total]] = await Promise.all([
    baseQuery(db)
      .where(where)
      .orderBy(orderBy(sortColumns, query.sort, query.dir, "paymentDate"), desc(payments.createdAt))
      .limit(query.pageSize)
      .offset(offsetOf(query.page, query.pageSize)),
    db.select({ n: count() }).from(payments).innerJoin(agencies, eq(agencies.id, payments.agencyId)).where(where),
  ]);
  return { items: rows.map(toPaymentRow), page: query.page, pageSize: query.pageSize, total: total?.n ?? 0 };
}

export async function getPayment(id: string): Promise<PaymentDetail> {
  const [[r], allocations] = await Promise.all([baseQuery(db).where(eq(payments.id, id)).limit(1), listAllocationsFor({ paymentId: id })]);
  if (!r) throw notFound("Payment");
  return { ...toPaymentRow(r), allocations };
}

/** PRD 9.4: duplicate UTRs are flagged; saving anyway needs a recorded reason. */
async function checkDuplicateUtr(dbx: DbOrTx, utr: string | undefined, overrideReason: string | undefined, exceptId?: string) {
  if (!utr) return null;
  const conditions: SQL[] = [eq(payments.utr, utr), eq(payments.status, "active")];
  if (exceptId) conditions.push(ne(payments.id, exceptId));
  const [dup] = await dbx
    .select({ id: payments.id, code: payments.code, paymentDate: payments.paymentDate, amountReceived: payments.amountReceived })
    .from(payments)
    .where(and(...conditions))
    .limit(1);
  if (!dup) return null;
  if (!overrideReason) {
    throw conflict("duplicate_utr", `This UTR / transaction ID is already on ${dup.code}. Enter a reason to save it anyway.`, "utr", {
      existing: { ...dup, amountReceived: money(dup.amountReceived) },
    });
  }
  return dup;
}

export async function createPayment(actor: Actor, input: PaymentInput, ip: string | null): Promise<PaymentDetail> {
  return db.transaction(async (tx) => {
    const [agency] = await tx.select({ status: agencies.status }).from(agencies).where(eq(agencies.id, input.agencyId)).limit(1);
    if (!agency) throw badRequest("agency_not_found", "Selected agency does not exist", "agencyId");
    if (agency.status !== "active") throw unprocessable("agency_inactive", "This agency is inactive. Reactivate it first.", "agencyId");

    const dup = await checkDuplicateUtr(tx, input.utr, input.utrOverrideReason);
    const code = await nextCode(tx, "payment");
    const [p] = await tx
      .insert(payments)
      .values({
        code,
        agencyId: input.agencyId,
        paymentDate: input.paymentDate,
        amountReceived: input.amountReceived,
        paymentMode: input.paymentMode ?? null,
        bankAccount: input.bankAccount ?? null,
        utr: input.utr ?? null,
        remarks: input.remarks ?? null,
        createdById: actor?.id ?? null,
      })
      .returning();
    if (!p) throw new Error("Insert returned no row");

    await writeAudit(tx, actor, {
      entity: "payment",
      recordId: p.id,
      recordCode: p.code,
      action: "create",
      after: { ...p, amountReceived: money(p.amountReceived) },
      reason: dup ? `Duplicate UTR override (also on ${dup.code}): ${input.utrOverrideReason}` : null,
      ip,
    });

    if (input.allocations?.length) {
      await allocateWithinTx(tx, actor, p.id, input.allocations, ip);
    }

    const [r] = await baseQuery(tx).where(eq(payments.id, p.id)).limit(1);
    return { ...toPaymentRow(r!), allocations: await listAllocationsFor({ paymentId: p.id }, tx) };
  });
}

export async function updatePayment(actor: Actor, id: string, input: PaymentUpdateInput, ip: string | null): Promise<PaymentDetail> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(payments).where(eq(payments.id, id)).for("update").limit(1);
    if (!existing) throw notFound("Payment");
    if (existing.status === "cancelled") throw unprocessable("payment_cancelled", "A cancelled payment cannot be edited");

    const [beforeJoined] = await baseQuery(tx).where(eq(payments.id, id)).limit(1);
    const before = toPaymentRow(beforeJoined!);

    if (input.amountReceived !== undefined && Number(input.amountReceived) < Number(before.allocatedAmount)) {
      throw unprocessable(
        "amount_below_allocated",
        `Amount received cannot be less than the ₹${before.allocatedAmount} already allocated from this payment`,
        "amountReceived",
      );
    }
    let overrideNote: string | null = null;
    if (input.utr !== undefined && input.utr !== existing.utr) {
      const dup = await checkDuplicateUtr(tx, input.utr, input.utrOverrideReason, id);
      if (dup) overrideNote = `Duplicate UTR override (also on ${dup.code}): ${input.utrOverrideReason}`;
    }

    const patch: Partial<typeof payments.$inferInsert> = { updatedAt: new Date() };
    if (input.paymentDate !== undefined) patch.paymentDate = input.paymentDate;
    if (input.amountReceived !== undefined) patch.amountReceived = input.amountReceived;
    if (input.paymentMode !== undefined) patch.paymentMode = input.paymentMode;
    if (input.bankAccount !== undefined) patch.bankAccount = input.bankAccount ?? null;
    if (input.utr !== undefined) patch.utr = input.utr ?? null;
    if (input.remarks !== undefined) patch.remarks = input.remarks ?? null;

    await tx.update(payments).set(patch).where(eq(payments.id, id));
    const [afterJoined] = await baseQuery(tx).where(eq(payments.id, id)).limit(1);
    const after = toPaymentRow(afterJoined!);
    const changes = diff({ ...before, updatedAt: "" }, { ...after, updatedAt: "" });
    await writeAudit(tx, actor, { entity: "payment", recordId: id, recordCode: existing.code, action: "update", ...changes, reason: overrideNote, ip });
    return { ...after, allocations: await listAllocationsFor({ paymentId: id }, tx) };
  });
}

export async function cancelPayment(actor: Actor, id: string, reason: string, ip: string | null): Promise<PaymentDetail> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(payments).where(eq(payments.id, id)).for("update").limit(1);
    if (!existing) throw notFound("Payment");
    if (existing.status === "cancelled") throw unprocessable("already_cancelled", "This payment is already cancelled");
    const [j] = await baseQuery(tx).where(eq(payments.id, id)).limit(1);
    if (Number(j!.allocated) > 0) {
      throw unprocessable("has_allocations", "This payment is allocated to campaigns. Reverse those allocations before cancelling.");
    }
    await tx
      .update(payments)
      .set({ status: "cancelled", cancelReason: reason, cancelledAt: new Date(), cancelledById: actor?.id ?? null, updatedAt: new Date() })
      .where(eq(payments.id, id));
    await writeAudit(tx, actor, {
      entity: "payment",
      recordId: id,
      recordCode: existing.code,
      action: "cancel",
      before: { status: "active" },
      after: { status: "cancelled" },
      reason,
      ip,
    });
    const [afterJoined] = await baseQuery(tx).where(eq(payments.id, id)).limit(1);
    return { ...toPaymentRow(afterJoined!), allocations: await listAllocationsFor({ paymentId: id }, tx) };
  });
}
