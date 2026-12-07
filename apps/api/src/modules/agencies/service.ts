import { and, count, eq, ilike, ne, or, sql, type SQL } from "drizzle-orm";
import {
  normaliseName,
  type AgencyDetail,
  type AgencyInput,
  type AgencyListQuery,
  type AgencyRow,
  type AgencyTotals,
  type AgencyUpdateInput,
  type Paginated,
} from "@taggify/shared";
import { db, type DbOrTx } from "../../db/client.js";
import { agencies, campaigns, pages, paymentAllocations, payments } from "../../db/schema.js";
import { diff, writeAudit, type Actor } from "../../lib/audit.js";
import { businessToday, money } from "../../lib/balances.js";
import { nextCode } from "../../lib/codes.js";
import { conflict, notFound, unprocessable } from "../../lib/errors.js";
import { offsetOf, orderBy } from "../../lib/list.js";
import { insertPages } from "../pages/service.js";

type AgencyRecord = typeof agencies.$inferSelect;

export function toAgencyRow(a: AgencyRecord): AgencyRow {
  return {
    id: a.id,
    code: a.code,
    name: a.name,
    mergedIntoId: a.mergedIntoId,
    contactPerson: a.contactPerson,
    email: a.email,
    phone: a.phone,
    notes: a.notes,
    status: a.status,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function listAgencies(query: AgencyListQuery): Promise<Paginated<AgencyRow>> {
  const conditions: SQL[] = [];
  if (query.q) {
    conditions.push(
      or(
        ilike(agencies.name, `%${query.q}%`),
        ilike(agencies.code, `%${query.q}%`),
        ilike(agencies.contactPerson, `%${query.q}%`),
      )!,
    );
  }
  if (query.status) conditions.push(eq(agencies.status, query.status));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [total]] = await Promise.all([
    db
      .select()
      .from(agencies)
      .where(where)
      .orderBy(
        orderBy(
          { name: agencies.name, code: agencies.code, createdAt: agencies.createdAt, status: agencies.status },
          query.sort,
          query.sort ? query.dir : "asc",
          "name",
        ),
      )
      .limit(query.pageSize)
      .offset(offsetOf(query.page, query.pageSize)),
    db.select({ n: count() }).from(agencies).where(where),
  ]);
  return { items: rows.map(toAgencyRow), page: query.page, pageSize: query.pageSize, total: total?.n ?? 0 };
}

/** PRD 9.3: agency-level figures derived from campaigns, payments and allocations. */
export async function agencyTotals(dbx: DbOrTx, agencyId: string): Promise<AgencyTotals> {
  const campaignQuery = dbx.execute<{
    campaign_count: string;
    total_value: string;
    total_allocated: string;
    unpaid: string;
    partial: string;
    paid: string;
    overdue: string;
  }>(sql`
    WITH c AS (
      SELECT
        ${campaigns.agreedAmount} AS agreed,
        ${campaigns.dueDate} AS due_date,
        COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
                  WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active'), 0) AS allocated
      FROM ${campaigns}
      WHERE ${campaigns.agencyId} = ${agencyId} AND ${campaigns.status} = 'active'
    )
    SELECT
      COUNT(*)::int AS campaign_count,
      COALESCE(SUM(agreed), 0)::numeric(14,2) AS total_value,
      COALESCE(SUM(allocated), 0)::numeric(14,2) AS total_allocated,
      COUNT(*) FILTER (WHERE allocated <= 0)::int AS unpaid,
      COUNT(*) FILTER (WHERE allocated > 0 AND allocated < agreed)::int AS partial,
      COUNT(*) FILTER (WHERE allocated >= agreed)::int AS paid,
      COUNT(*) FILTER (WHERE due_date IS NOT NULL AND due_date < ${businessToday} AND agreed - allocated > 0)::int AS overdue
    FROM c
  `).then((r) => r.rows);
  const paymentQuery = dbx.execute<{ unallocated: string }>(sql`
    SELECT COALESCE(SUM(${payments.amountReceived} - COALESCE((
      SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
      WHERE ${paymentAllocations.paymentId} = ${payments.id} AND ${paymentAllocations.status} = 'active'), 0)), 0)::numeric(14,2) AS unallocated
    FROM ${payments}
    WHERE ${payments.agencyId} = ${agencyId} AND ${payments.status} = 'active'
  `).then((r) => r.rows);
  // Outside a transaction the two reads run side by side; inside one they share a
  // connection, so they run in turn.
  const [[c], [p]] = dbx === db ? await Promise.all([campaignQuery, paymentQuery]) : [await campaignQuery, await paymentQuery];

  const totalValue = Number(c?.total_value ?? 0);
  const totalAllocated = Number(c?.total_allocated ?? 0);
  return {
    campaignCount: Number(c?.campaign_count ?? 0),
    totalCampaignValue: money(totalValue),
    totalAllocated: money(totalAllocated),
    totalOutstanding: money(totalValue - totalAllocated),
    totalUnallocated: money(p?.unallocated),
    unpaidCount: Number(c?.unpaid ?? 0),
    partiallyPaidCount: Number(c?.partial ?? 0),
    paidCount: Number(c?.paid ?? 0),
    overdueCount: Number(c?.overdue ?? 0),
  };
}

export async function getAgency(id: string): Promise<AgencyDetail> {
  const [[a], totals] = await Promise.all([db.select().from(agencies).where(eq(agencies.id, id)).limit(1), agencyTotals(db, id)]);
  if (!a) throw notFound("Agency");
  return { ...toAgencyRow(a), totals };
}

/** PRD 5: warn on likely duplicates using normalised name matching. */
async function findDuplicate(normalised: string, exceptId?: string) {
  const conditions: SQL[] = [eq(agencies.normalisedName, normalised)];
  if (exceptId) conditions.push(ne(agencies.id, exceptId));
  const [dup] = await db
    .select({ id: agencies.id, code: agencies.code, name: agencies.name })
    .from(agencies)
    .where(and(...conditions))
    .limit(1);
  return dup;
}

export async function createAgency(actor: Actor, input: AgencyInput, ip: string | null): Promise<AgencyRow> {
  const normalised = normaliseName(input.name);
  const dup = await findDuplicate(normalised);
  if (dup && !input.confirmDuplicate) {
    throw conflict("duplicate_agency", `An agency with a similar name already exists: ${dup.name} (${dup.code})`, "name", {
      existing: dup,
    });
  }

  return db.transaction(async (tx) => {
    const code = await nextCode(tx, "agency");
    const [a] = await tx
      .insert(agencies)
      .values({
        code,
        name: input.name,
        normalisedName: normalised,
        contactPerson: input.contactPerson ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        notes: input.notes ?? null,
        createdById: actor?.id ?? null,
      })
      .returning();
    if (!a) throw new Error("Insert returned no row");
    await writeAudit(tx, actor, {
      entity: "agency",
      recordId: a.id,
      recordCode: a.code,
      action: "create",
      after: toAgencyRow(a),
      reason: dup ? `Saved despite similar agency ${dup.code}` : null,
      ip,
    });
    await insertPages(tx, actor, { id: a.id, name: a.name }, input.pages ?? [], ip);
    return toAgencyRow(a);
  });
}

export async function updateAgency(
  actor: Actor,
  id: string,
  input: AgencyUpdateInput,
  ip: string | null,
): Promise<AgencyRow> {
  const [before] = await db.select().from(agencies).where(eq(agencies.id, id)).limit(1);
  if (!before) throw notFound("Agency");

  const patch: Partial<typeof agencies.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) {
    const normalised = normaliseName(input.name);
    const dup = await findDuplicate(normalised, id);
    if (dup && !input.confirmDuplicate) {
      throw conflict("duplicate_agency", `An agency with a similar name already exists: ${dup.name} (${dup.code})`, "name", {
        existing: dup,
      });
    }
    patch.name = input.name;
    patch.normalisedName = normalised;
  }
  if (input.contactPerson !== undefined) patch.contactPerson = input.contactPerson ?? null;
  if (input.email !== undefined) patch.email = input.email ?? null;
  if (input.phone !== undefined) patch.phone = input.phone ?? null;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.status !== undefined) patch.status = input.status;

  return db.transaction(async (tx) => {
    const [after] = await tx.update(agencies).set(patch).where(eq(agencies.id, id)).returning();
    if (!after) throw notFound("Agency");
    const b = toAgencyRow(before);
    const a = toAgencyRow(after);
    const changes = diff({ ...b, updatedAt: "" }, { ...a, updatedAt: "" });
    await writeAudit(tx, actor, {
      entity: "agency",
      recordId: id,
      recordCode: after.code,
      action: input.status && input.status !== before.status ? `status_${input.status}` : "update",
      ...changes,
      ip,
    });
    return a;
  });
}

/**
 * PRD 5 / 12: fold a duplicate agency into another. Campaigns and payments move to the
 * target with their IDs and allocation history intact; the source stays as an inactive
 * record pointing at the target, so old links and audit rows still resolve.
 */
export async function mergeAgency(actor: Actor, sourceId: string, targetId: string, reason: string, ip: string | null): Promise<AgencyRow> {
  if (sourceId === targetId) throw unprocessable("same_agency", "Choose a different agency to merge into", "targetAgencyId");
  return db.transaction(async (tx) => {
    const [source] = await tx.select().from(agencies).where(eq(agencies.id, sourceId)).for("update").limit(1);
    const [target] = await tx.select().from(agencies).where(eq(agencies.id, targetId)).for("update").limit(1);
    if (!source) throw notFound("Agency");
    if (!target) throw unprocessable("target_not_found", "The agency to merge into does not exist", "targetAgencyId");
    if (source.mergedIntoId) throw unprocessable("already_merged", `${source.code} has already been merged`);
    if (target.status !== "active") throw unprocessable("target_inactive", "Merge into an active agency", "targetAgencyId");

    const movedCampaigns = await tx.update(campaigns).set({ agencyId: targetId, updatedAt: new Date() }).where(eq(campaigns.agencyId, sourceId)).returning({ id: campaigns.id, code: campaigns.code });
    const movedPages = await tx.update(pages).set({ agencyId: targetId, updatedAt: new Date() }).where(eq(pages.agencyId, sourceId)).returning({ code: pages.code });
    const movedPayments = await tx.update(payments).set({ agencyId: targetId, updatedAt: new Date() }).where(eq(payments.agencyId, sourceId)).returning({ id: payments.id, code: payments.code });

    const note = `Merged into ${target.name} (${target.code}) on ${new Date().toISOString().slice(0, 10)}: ${reason}`;
    const [after] = await tx
      .update(agencies)
      .set({ status: "inactive", mergedIntoId: targetId, notes: source.notes ? `${source.notes}
${note}` : note, updatedAt: new Date() })
      .where(eq(agencies.id, sourceId))
      .returning();

    await writeAudit(tx, actor, {
      entity: "agency",
      recordId: sourceId,
      recordCode: source.code,
      action: "merge",
      before: { status: source.status, pages: movedPages.map((p) => p.code), campaigns: movedCampaigns.map((c) => c.code), payments: movedPayments.map((p) => p.code) },
      after: { status: "inactive", mergedInto: target.code },
      reason,
      ip,
    });
    await writeAudit(tx, actor, {
      entity: "agency",
      recordId: targetId,
      recordCode: target.code,
      action: "merge_received",
      after: { from: source.code, pages: movedPages.map((p) => p.code), campaigns: movedCampaigns.map((c) => c.code), payments: movedPayments.map((p) => p.code) },
      reason,
      ip,
    });
    return toAgencyRow(after!);
  });
}

/** Lightweight options for pickers: active agencies only, matched by name or code. */
export async function searchAgencyOptions(q: string | undefined, includeInactiveId?: string) {
  const conditions: SQL[] = [];
  const active = includeInactiveId
    ? or(eq(agencies.status, "active"), eq(agencies.id, includeInactiveId))!
    : eq(agencies.status, "active");
  conditions.push(active);
  if (q) conditions.push(or(ilike(agencies.name, `%${q}%`), ilike(agencies.code, `%${q}%`))!);
  const rows = await db
    .select({ id: agencies.id, code: agencies.code, name: agencies.name, status: agencies.status })
    .from(agencies)
    .where(and(...conditions))
    .orderBy(agencies.name)
    .limit(50);
  return rows;
}
