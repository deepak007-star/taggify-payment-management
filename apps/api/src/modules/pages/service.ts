import { and, count, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { PageDetail, PageInput, PageListQuery, PageRow, PageUpdateInput, Paginated } from "@taggify/shared";
import { db } from "../../db/client.js";
import { campaigns, pages, paymentAllocations } from "../../db/schema.js";
import { diff, writeAudit, type Actor } from "../../lib/audit.js";
import { money } from "../../lib/balances.js";
import { nextCode } from "../../lib/codes.js";
import { notFound } from "../../lib/errors.js";
import { offsetOf, orderBy } from "../../lib/list.js";

type PageRecord = typeof pages.$inferSelect;

export function toPageRow(p: PageRecord): PageRow {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    platform: p.platform,
    handle: p.handle,
    notes: p.notes,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export async function listPages(query: PageListQuery): Promise<Paginated<PageRow>> {
  const conditions: SQL[] = [];
  if (query.q) {
    conditions.push(or(ilike(pages.name, `%${query.q}%`), ilike(pages.code, `%${query.q}%`), ilike(pages.handle, `%${query.q}%`))!);
  }
  if (query.status) conditions.push(eq(pages.status, query.status));
  if (query.platform) conditions.push(eq(pages.platform, query.platform));
  const where = conditions.length ? and(...conditions) : undefined;

  const [rows, [total]] = await Promise.all([
    db
      .select()
      .from(pages)
      .where(where)
      .orderBy(
        orderBy(
          { name: pages.name, code: pages.code, platform: pages.platform, createdAt: pages.createdAt, status: pages.status },
          query.sort,
          query.sort ? query.dir : "asc",
          "name",
        ),
      )
      .limit(query.pageSize)
      .offset(offsetOf(query.page, query.pageSize)),
    db.select({ n: count() }).from(pages).where(where),
  ]);
  return { items: rows.map(toPageRow), page: query.page, pageSize: query.pageSize, total: total?.n ?? 0 };
}

export async function getPage(id: string): Promise<PageDetail> {
  const [p] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
  if (!p) throw notFound("Page");
  const [t] = await db
    .execute<{ campaign_count: string; total_value: string; total_allocated: string }>(
      sql`
      SELECT COUNT(*)::int AS campaign_count,
             COALESCE(SUM(${campaigns.agreedAmount}), 0)::numeric(14,2) AS total_value,
             COALESCE(SUM((SELECT COALESCE(SUM(${paymentAllocations.amount}), 0) FROM ${paymentAllocations}
                WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active')), 0)::numeric(14,2) AS total_allocated
      FROM ${campaigns}
      WHERE ${campaigns.pageId} = ${id} AND ${campaigns.status} = 'active'`,
    )
    .then((r) => r.rows);
  const value = Number(t?.total_value ?? 0);
  const allocated = Number(t?.total_allocated ?? 0);
  return {
    ...toPageRow(p),
    totals: {
      campaignCount: Number(t?.campaign_count ?? 0),
      totalCampaignValue: money(value),
      totalOutstanding: money(value - allocated),
    },
  };
}

export async function createPage(actor: Actor, input: PageInput, ip: string | null): Promise<PageRow> {
  return db.transaction(async (tx) => {
    const code = await nextCode(tx, "page");
    const [p] = await tx
      .insert(pages)
      .values({
        code,
        name: input.name,
        platform: input.platform ?? null,
        handle: input.handle ?? null,
        notes: input.notes ?? null,
        createdById: actor?.id ?? null,
      })
      .returning();
    if (!p) throw new Error("Insert returned no row");
    await writeAudit(tx, actor, { entity: "page", recordId: p.id, recordCode: p.code, action: "create", after: toPageRow(p), ip });
    return toPageRow(p);
  });
}

export async function updatePage(actor: Actor, id: string, input: PageUpdateInput, ip: string | null): Promise<PageRow> {
  const [before] = await db.select().from(pages).where(eq(pages.id, id)).limit(1);
  if (!before) throw notFound("Page");

  const patch: Partial<typeof pages.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.platform !== undefined) patch.platform = input.platform ?? null;
  if (input.handle !== undefined) patch.handle = input.handle ?? null;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.status !== undefined) patch.status = input.status;

  return db.transaction(async (tx) => {
    const [after] = await tx.update(pages).set(patch).where(eq(pages.id, id)).returning();
    if (!after) throw notFound("Page");
    const changes = diff({ ...toPageRow(before), updatedAt: "" }, { ...toPageRow(after), updatedAt: "" });
    await writeAudit(tx, actor, {
      entity: "page",
      recordId: id,
      recordCode: after.code,
      action: input.status && input.status !== before.status ? `status_${input.status}` : "update",
      ...changes,
      ip,
    });
    return toPageRow(after);
  });
}

export async function searchPageOptions(q: string | undefined, includeInactiveId?: string) {
  const conditions: SQL[] = [
    includeInactiveId ? or(eq(pages.status, "active"), eq(pages.id, includeInactiveId))! : eq(pages.status, "active"),
  ];
  if (q) conditions.push(or(ilike(pages.name, `%${q}%`), ilike(pages.code, `%${q}%`), ilike(pages.handle, `%${q}%`))!);
  return db
    .select({ id: pages.id, code: pages.code, name: pages.name, platform: pages.platform, status: pages.status })
    .from(pages)
    .where(and(...conditions))
    .orderBy(pages.name)
    .limit(50);
}
