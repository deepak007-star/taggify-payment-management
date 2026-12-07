import { and, count, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { PageBatchInput, PageBatchItem, PageDetail, PageInput, PageListQuery, PageRow, PageUpdateInput, Paginated } from "@taggify/shared";
import { db, type DbOrTx } from "../../db/client.js";
import { agencies, campaignPages, campaigns, pages, paymentAllocations } from "../../db/schema.js";
import { diff, writeAudit, writeAuditMany, type Actor } from "../../lib/audit.js";
import { campaignPageCount, money } from "../../lib/balances.js";
import { nextCodes } from "../../lib/codes.js";
import { badRequest, notFound, unprocessable } from "../../lib/errors.js";
import { offsetOf, orderBy } from "../../lib/list.js";

type PageRecord = typeof pages.$inferSelect;

export function toPageRow(p: PageRecord, agencyName: string | null): PageRow {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    agencyId: p.agencyId,
    agencyName,
    platform: p.platform,
    handle: p.handle,
    notes: p.notes,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

const withAgency = (dbx: DbOrTx) =>
  dbx.select({ p: pages, agencyName: agencies.name }).from(pages).leftJoin(agencies, eq(agencies.id, pages.agencyId));

async function loadRow(dbx: DbOrTx, id: string): Promise<PageRow | null> {
  const [r] = await withAgency(dbx).where(eq(pages.id, id)).limit(1);
  return r ? toPageRow(r.p, r.agencyName) : null;
}

export async function listPages(query: PageListQuery): Promise<Paginated<PageRow>> {
  const conditions: SQL[] = [];
  if (query.q) {
    conditions.push(
      or(ilike(pages.name, `%${query.q}%`), ilike(pages.code, `%${query.q}%`), ilike(pages.handle, `%${query.q}%`), ilike(agencies.name, `%${query.q}%`))!,
    );
  }
  if (query.status) conditions.push(eq(pages.status, query.status));
  if (query.platform) conditions.push(eq(pages.platform, query.platform));
  if (query.agencyId) conditions.push(eq(pages.agencyId, query.agencyId));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [total]] = await Promise.all([
    withAgency(db)
      .where(where)
      .orderBy(
        orderBy(
          { name: pages.name, code: pages.code, agency: agencies.name, platform: pages.platform, createdAt: pages.createdAt, status: pages.status },
          query.sort,
          query.sort ? query.dir : "asc",
          "name",
        ),
      )
      .limit(query.pageSize)
      .offset(offsetOf(query.page, query.pageSize)),
    db.select({ n: count() }).from(pages).leftJoin(agencies, eq(agencies.id, pages.agencyId)).where(where),
  ]);
  return { items: rows.map((r) => toPageRow(r.p, r.agencyName)), page: query.page, pageSize: query.pageSize, total: total?.n ?? 0 };
}

export async function getPage(id: string): Promise<PageDetail> {
  // Independent reads, so they share one network wait instead of two.
  const [row, [t]] = await Promise.all([loadRow(db, id), pageTotals(id)]);
  if (!row) throw notFound("Page");
  const value = Number(t?.total_value ?? 0);
  const allocated = Number(t?.total_allocated ?? 0);
  return {
    ...row,
    totals: {
      campaignCount: Number(t?.campaign_count ?? 0),
      sharedCampaignCount: Number(t?.shared_count ?? 0),
      totalCampaignValue: money(value),
      totalOutstanding: money(value - allocated),
    },
  };
}

/** This page's figures. A campaign on several pages counts an equal share on each. */
function pageTotals(id: string) {
  return db
    .execute<{ campaign_count: string; shared_count: string; total_value: string; total_allocated: string }>(
      sql`
      WITH c AS (
        SELECT ${campaigns.agreedAmount} AS agreed, ${campaignPageCount} AS page_count,
               (SELECT COALESCE(SUM(${paymentAllocations.amount}), 0) FROM ${paymentAllocations}
                WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active') AS allocated
        FROM ${campaigns}
        WHERE EXISTS (SELECT 1 FROM ${campaignPages} WHERE ${campaignPages.campaignId} = ${campaigns.id} AND ${campaignPages.pageId} = ${id})
          AND ${campaigns.status} = 'active'
      )
      SELECT COUNT(*)::int AS campaign_count,
             COUNT(*) FILTER (WHERE page_count > 1)::int AS shared_count,
             COALESCE(SUM(agreed / page_count), 0)::numeric(14,2) AS total_value,
             COALESCE(SUM(allocated / page_count), 0)::numeric(14,2) AS total_allocated
      FROM c`,
    )
    .then((r) => r.rows);
}

/** Checks the agency exists and is active; returns its name for the page rows. */
async function assertActiveAgency(dbx: DbOrTx, agencyId: string): Promise<string> {
  const [a] = await dbx.select({ status: agencies.status, name: agencies.name }).from(agencies).where(eq(agencies.id, agencyId)).limit(1);
  if (!a) throw badRequest("agency_not_found", "Selected agency does not exist", "agencyId");
  if (a.status !== "active") throw unprocessable("agency_inactive", "This agency is inactive. Reactivate it first.", "agencyId");
  return a.name;
}

/**
 * Inserts pages for one agency with their codes and audit entries. Three statements however
 * many pages there are: reserve the codes, insert the rows, insert the audit rows.
 * The caller has already checked the agency.
 */
export async function insertPages(
  tx: DbOrTx,
  actor: Actor,
  agency: { id: string; name: string },
  inputs: PageBatchItem[],
  ip: string | null,
): Promise<PageRow[]> {
  if (inputs.length === 0) return [];
  const codes = await nextCodes(tx, "page", inputs.length);
  const inserted = await tx
    .insert(pages)
    .values(
      inputs.map((input, i) => ({
        code: codes[i]!,
        agencyId: agency.id,
        name: input.name,
        platform: input.platform ?? null,
        handle: input.handle ?? null,
        notes: input.notes ?? null,
        createdById: actor?.id ?? null,
      })),
    )
    .returning();
  if (inserted.length !== inputs.length) throw new Error("Insert returned the wrong number of rows");
  // Return the rows in the order they were entered, whatever order the database reports them in.
  const byCode = new Map(inserted.map((p) => [p.code, p]));
  const rows = codes.map((code) => toPageRow(byCode.get(code)!, agency.name));
  await writeAuditMany(
    tx,
    actor,
    rows.map((row) => ({ entity: "page" as const, recordId: row.id, recordCode: row.code, action: "create", after: row, ip })),
  );
  return rows;
}

export async function createPage(actor: Actor, input: PageInput, ip: string | null): Promise<PageRow> {
  return db.transaction(async (tx) => {
    const name = await assertActiveAgency(tx, input.agencyId);
    const [row] = await insertPages(tx, actor, { id: input.agencyId, name }, [input], ip);
    return row!;
  });
}

/** Adds several pages to one agency; all are saved or none. */
export async function createPages(actor: Actor, input: PageBatchInput, ip: string | null): Promise<PageRow[]> {
  return db.transaction(async (tx) => {
    const name = await assertActiveAgency(tx, input.agencyId);
    return insertPages(tx, actor, { id: input.agencyId, name }, input.pages, ip);
  });
}

export async function updatePage(actor: Actor, id: string, input: PageUpdateInput, ip: string | null): Promise<PageRow> {
  return db.transaction(async (tx) => {
    const before = await loadRow(tx, id);
    if (!before) throw notFound("Page");

    const patch: Partial<typeof pages.$inferInsert> = { updatedAt: new Date() };
    if (input.agencyId !== undefined && input.agencyId !== before.agencyId) {
      // Moving a page would put its existing campaigns under the wrong agency.
      const [used] = await tx.select({ n: count() }).from(campaignPages).where(eq(campaignPages.pageId, id));
      if ((used?.n ?? 0) > 0) {
        throw unprocessable("agency_locked", "This page already has campaigns, so its agency cannot change.", "agencyId");
      }
      await assertActiveAgency(tx, input.agencyId);
      patch.agencyId = input.agencyId;
    }
    if (input.name !== undefined) patch.name = input.name;
    if (input.platform !== undefined) patch.platform = input.platform ?? null;
    if (input.handle !== undefined) patch.handle = input.handle ?? null;
    if (input.notes !== undefined) patch.notes = input.notes ?? null;
    if (input.status !== undefined) patch.status = input.status;

    await tx.update(pages).set(patch).where(eq(pages.id, id));
    const after = (await loadRow(tx, id))!;
    const changes = diff({ ...before, updatedAt: "" }, { ...after, updatedAt: "" });
    await writeAudit(tx, actor, {
      entity: "page",
      recordId: id,
      recordCode: after.code,
      action: input.status && input.status !== before.status ? `status_${input.status}` : "update",
      ...changes,
      ip,
    });
    return after;
  });
}

/** Picker options. With agencyId, only that agency's pages: the campaign form uses this. */
export async function searchPageOptions(q: string | undefined, includeInactiveId?: string, agencyId?: string) {
  const conditions: SQL[] = [
    includeInactiveId ? or(eq(pages.status, "active"), eq(pages.id, includeInactiveId))! : eq(pages.status, "active"),
  ];
  if (agencyId) conditions.push(eq(pages.agencyId, agencyId));
  if (q) conditions.push(or(ilike(pages.name, `%${q}%`), ilike(pages.code, `%${q}%`), ilike(pages.handle, `%${q}%`))!);
  return db
    .select({ id: pages.id, code: pages.code, name: pages.name, platform: pages.platform, status: pages.status, agencyId: pages.agencyId })
    .from(pages)
    .where(and(...conditions))
    .orderBy(pages.name)
    .limit(50);
}
