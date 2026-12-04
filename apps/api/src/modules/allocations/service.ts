import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { formatINR, type AllocationLine, type AllocationRow } from "@taggify/shared";
import { db, type DbOrTx, type Tx } from "../../db/client.js";
import { campaigns, paymentAllocations, payments, users } from "../../db/schema.js";
import { writeAudit, type Actor } from "../../lib/audit.js";
import { money } from "../../lib/balances.js";
import { nextCode } from "../../lib/codes.js";
import { notFound, unprocessable } from "../../lib/errors.js";
import { iso } from "../../lib/http.js";

const createdBy = alias(users, "created_by");
const reversedBy = alias(users, "reversed_by");

export async function listAllocationsFor(
  filter: { paymentId?: string; campaignId?: string },
  dbx: DbOrTx = db,
): Promise<AllocationRow[]> {
  const conditions: SQL[] = [];
  if (filter.paymentId) conditions.push(eq(paymentAllocations.paymentId, filter.paymentId));
  if (filter.campaignId) conditions.push(eq(paymentAllocations.campaignId, filter.campaignId));

  const rows = await dbx
    .select({
      a: paymentAllocations,
      paymentCode: payments.code,
      paymentDate: payments.paymentDate,
      campaignCode: campaigns.code,
      campaignName: campaigns.name,
      campaignDate: campaigns.campaignDate,
      createdByName: createdBy.name,
      reversedByName: reversedBy.name,
    })
    .from(paymentAllocations)
    .innerJoin(payments, eq(payments.id, paymentAllocations.paymentId))
    .innerJoin(campaigns, eq(campaigns.id, paymentAllocations.campaignId))
    .leftJoin(createdBy, eq(createdBy.id, paymentAllocations.createdById))
    .leftJoin(reversedBy, eq(reversedBy.id, paymentAllocations.reversedById))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(paymentAllocations.createdAt));

  return rows.map((r) => ({
    id: r.a.id,
    code: r.a.code,
    paymentId: r.a.paymentId,
    paymentCode: r.paymentCode,
    paymentDate: r.paymentDate,
    campaignId: r.a.campaignId,
    campaignCode: r.campaignCode,
    campaignName: r.campaignName,
    campaignDate: r.campaignDate,
    amount: money(r.a.amount),
    status: r.a.status,
    reason: r.a.reason,
    createdByName: r.createdByName,
    createdAt: r.a.createdAt.toISOString(),
    reversedByName: r.reversedByName,
    reversedAt: iso(r.a.reversedAt),
  }));
}

/**
 * Adds allocations from one payment to one or more campaigns inside the caller's
 * transaction. Locks the payment and campaign rows first so two users cannot
 * over-allocate the same money at once (PRD 9.4, 14).
 */
export async function allocateWithinTx(
  tx: Tx,
  actor: Actor,
  paymentId: string,
  lines: AllocationLine[],
  ip: string | null,
): Promise<AllocationRow[]> {
  // Merge duplicate campaign lines so one campaign gets one allocation row per request.
  const merged = new Map<string, number>();
  for (const line of lines) {
    merged.set(line.campaignId, (merged.get(line.campaignId) ?? 0) + Math.round(Number(line.amount) * 100));
  }
  const campaignIds = [...merged.keys()];

  const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update").limit(1);
  if (!payment) throw notFound("Payment");
  if (payment.status === "cancelled") throw unprocessable("payment_cancelled", "A cancelled payment cannot be allocated");

  const lockedCampaigns = await tx
    .select()
    .from(campaigns)
    .where(inArray(campaigns.id, campaignIds))
    .for("update")
    .orderBy(campaigns.code);
  const byId = new Map(lockedCampaigns.map((c) => [c.id, c]));

  for (const id of campaignIds) {
    const c = byId.get(id);
    if (!c) throw unprocessable("campaign_not_found", "One of the selected campaigns does not exist", "allocations");
    if (c.status === "cancelled") {
      throw unprocessable("campaign_cancelled", `${c.code} is cancelled and cannot receive payments`, "allocations");
    }
    if (c.agencyId !== payment.agencyId) {
      throw unprocessable(
        "agency_mismatch",
        `${c.code} belongs to a different agency. A payment can only be allocated to campaigns of the same agency.`,
        "allocations",
      );
    }
  }

  // Current balances, computed inside the lock.
  const [pSum] = await tx
    .select({ allocated: sql<string>`COALESCE(SUM(${paymentAllocations.amount}), 0)` })
    .from(paymentAllocations)
    .where(and(eq(paymentAllocations.paymentId, paymentId), eq(paymentAllocations.status, "active")));
  const paymentRemaining = Math.round(Number(payment.amountReceived) * 100) - Math.round(Number(pSum?.allocated ?? 0) * 100);

  const cSums = await tx
    .select({
      campaignId: paymentAllocations.campaignId,
      allocated: sql<string>`COALESCE(SUM(${paymentAllocations.amount}), 0)`,
    })
    .from(paymentAllocations)
    .where(and(inArray(paymentAllocations.campaignId, campaignIds), eq(paymentAllocations.status, "active")))
    .groupBy(paymentAllocations.campaignId);
  const allocatedByCampaign = new Map(cSums.map((r) => [r.campaignId, Math.round(Number(r.allocated) * 100)]));

  const totalRequested = [...merged.values()].reduce((a, b) => a + b, 0);
  if (totalRequested > paymentRemaining) {
    throw unprocessable(
      "exceeds_payment",
      `Total allocation ${formatINR(totalRequested / 100)} exceeds the payment's unallocated balance of ${formatINR(paymentRemaining / 100)}`,
      "allocations",
      { limit: money(paymentRemaining / 100) },
    );
  }

  for (const [id, paise] of merged) {
    const c = byId.get(id)!;
    const outstanding = Math.round(Number(c.agreedAmount) * 100) - (allocatedByCampaign.get(id) ?? 0);
    if (paise > outstanding) {
      throw unprocessable(
        "exceeds_campaign",
        `${formatINR(paise / 100)} exceeds the outstanding ${formatINR(outstanding / 100)} on ${c.code}`,
        `allocations.${id}`,
        { campaignId: id, limit: money(outstanding / 100) },
      );
    }
  }

  const created: string[] = [];
  for (const [id, paise] of merged) {
    const code = await nextCode(tx, "allocation");
    const [row] = await tx
      .insert(paymentAllocations)
      .values({
        code,
        paymentId,
        campaignId: id,
        amount: money(paise / 100),
        createdById: actor?.id ?? null,
      })
      .returning({ id: paymentAllocations.id });
    created.push(row!.id);
    await writeAudit(tx, actor, {
      entity: "allocation",
      recordId: row!.id,
      recordCode: code,
      action: "create",
      after: { paymentId, paymentCode: payment.code, campaignId: id, campaignCode: byId.get(id)!.code, amount: money(paise / 100) },
      ip,
    });
  }

  const all = await listAllocationsFor({ paymentId }, tx);
  return all.filter((a) => created.includes(a.id));
}

export async function allocate(actor: Actor, paymentId: string, lines: AllocationLine[], ip: string | null) {
  return db.transaction((tx) => allocateWithinTx(tx, actor, paymentId, lines, ip));
}

/** PRD 12: reversal keeps the original row and records who, when and why. */
export async function reverseAllocation(actor: Actor, id: string, reason: string, ip: string | null): Promise<AllocationRow> {
  return db.transaction(async (tx) => {
    const [a] = await tx.select().from(paymentAllocations).where(eq(paymentAllocations.id, id)).for("update").limit(1);
    if (!a) throw notFound("Allocation");
    if (a.status === "reversed") throw unprocessable("already_reversed", "This allocation has already been reversed");
    await tx
      .update(paymentAllocations)
      .set({ status: "reversed", reason, reversedAt: new Date(), reversedById: actor?.id ?? null })
      .where(eq(paymentAllocations.id, id));
    await writeAudit(tx, actor, {
      entity: "allocation",
      recordId: id,
      recordCode: a.code,
      action: "reverse",
      before: { status: "active", amount: money(a.amount) },
      after: { status: "reversed" },
      reason,
      ip,
    });
    const rows = await listAllocationsFor({ paymentId: a.paymentId }, tx);
    return rows.find((r) => r.id === id)!;
  });
}
