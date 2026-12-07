import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import type {
  AgencyGroup,
  CampaignDetail,
  CampaignInput,
  CampaignListQuery,
  CampaignPageRef,
  CampaignRow,
  CampaignUpdateInput,
  Paginated,
  PaymentStatus,
} from "@taggify/shared";
import { db, type DbOrTx } from "../../db/client.js";
import { agencies, campaignPages, campaigns, pages } from "../../db/schema.js";
import { diff, writeAudit, type Actor } from "../../lib/audit.js";
import {
  campaignAllocated,
  campaignIsOverdue,
  campaignOutstanding,
  campaignPaymentStatus,
  money,
} from "../../lib/balances.js";
import { nextCode } from "../../lib/codes.js";
import { badRequest, notFound, unprocessable } from "../../lib/errors.js";
import { offsetOf, orderBy } from "../../lib/list.js";
import { listAllocationsFor } from "../allocations/service.js";

/** Every page of the campaign row in scope, in the order chosen. Correlated subquery. */
const campaignPageList: SQL<CampaignPageRef[]> = sql<CampaignPageRef[]>`COALESCE((
  SELECT json_agg(json_build_object('id', p.id, 'code', p.code, 'name', p.name) ORDER BY cp.position, p.name)
  FROM ${campaignPages} cp JOIN ${pages} p ON p.id = cp.page_id
  WHERE cp.campaign_id = ${campaigns.id}
), '[]'::json)`;

/** The campaign row in scope runs on this page (any of its pages, not only the first). */
export function campaignHasPage(pageId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${campaignPages} cp WHERE cp.campaign_id = ${campaigns.id} AND cp.page_id = ${pageId})`;
}

const campaignSelect = {
  c: campaigns,
  agencyName: agencies.name,
  firstPageName: pages.name,
  pageList: campaignPageList,
  allocated: campaignAllocated,
  outstanding: campaignOutstanding,
  paymentStatus: campaignPaymentStatus,
  isOverdue: campaignIsOverdue,
};

type Joined = {
  c: typeof campaigns.$inferSelect;
  agencyName: string;
  firstPageName: string;
  pageList: CampaignPageRef[];
  allocated: string;
  outstanding: string;
  paymentStatus: string;
  isOverdue: boolean;
};

export function toCampaignRow(r: Joined): CampaignRow {
  const { c } = r;
  const pageList = r.pageList?.length ? r.pageList : [{ id: c.pageId, code: "", name: r.firstPageName }];
  return {
    id: c.id,
    code: c.code,
    agencyId: c.agencyId,
    agencyName: r.agencyName,
    pageId: c.pageId,
    pageName: pageList.map((p) => p.name).join(", "),
    pages: pageList,
    name: c.name,
    campaignDate: c.campaignDate,
    description: c.description,
    postUrl: c.postUrl,
    agreedAmount: money(c.agreedAmount),
    dueDate: c.dueDate,
    remarks: c.remarks,
    status: c.status,
    cancelReason: c.cancelReason,
    allocatedAmount: money(r.allocated),
    outstandingAmount: money(r.outstanding),
    paymentStatus: r.paymentStatus as PaymentStatus,
    isOverdue: Boolean(r.isOverdue),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function baseQuery(dbx: DbOrTx) {
  return dbx
    .select(campaignSelect)
    .from(campaigns)
    .innerJoin(agencies, eq(agencies.id, campaigns.agencyId))
    .innerJoin(pages, eq(pages.id, campaigns.pageId));
}

function buildConditions(query: CampaignListQuery): SQL[] {
  const conditions: SQL[] = [];
  if (query.q) {
    conditions.push(
      or(
        ilike(campaigns.code, `%${query.q}%`),
        ilike(campaigns.name, `%${query.q}%`),
        ilike(agencies.name, `%${query.q}%`),
        sql`EXISTS (SELECT 1 FROM ${campaignPages} cp JOIN ${pages} sp ON sp.id = cp.page_id
          WHERE cp.campaign_id = ${campaigns.id} AND sp.name ILIKE ${`%${query.q}%`})`,
      )!,
    );
  }
  if (query.agencyId) conditions.push(eq(campaigns.agencyId, query.agencyId));
  if (query.pageId) conditions.push(campaignHasPage(query.pageId));
  conditions.push(eq(campaigns.status, query.status ?? "active"));
  if (query.paymentStatus) conditions.push(sql`${campaignPaymentStatus} = ${query.paymentStatus}`);
  if (query.overdue) conditions.push(campaignIsOverdue);
  if (query.withOutstanding) conditions.push(sql`${campaignOutstanding} > 0`);
  if (query.dateFrom) conditions.push(gte(campaigns.campaignDate, query.dateFrom));
  if (query.dateTo) conditions.push(lte(campaigns.campaignDate, query.dateTo));
  return conditions;
}

const sortColumns = {
  campaignDate: campaigns.campaignDate,
  code: campaigns.code,
  agency: agencies.name,
  page: pages.name,
  agreedAmount: campaigns.agreedAmount,
  outstanding: campaignOutstanding,
  paymentStatus: campaignPaymentStatus,
  dueDate: campaigns.dueDate,
  createdAt: campaigns.createdAt,
};

export async function listCampaigns(query: CampaignListQuery): Promise<Paginated<CampaignRow>> {
  const where = and(...buildConditions(query));
  const [rows, [total]] = await Promise.all([
    baseQuery(db)
      .where(where)
      .orderBy(orderBy(sortColumns, query.sort, query.dir, "campaignDate"), desc(campaigns.createdAt))
      .limit(query.pageSize)
      .offset(offsetOf(query.page, query.pageSize)),
    db
      .select({ n: count() })
      .from(campaigns)
      .innerJoin(agencies, eq(agencies.id, campaigns.agencyId))
      .innerJoin(pages, eq(pages.id, campaigns.pageId))
      .where(where),
  ]);
  return { items: rows.map(toCampaignRow), page: query.page, pageSize: query.pageSize, total: total?.n ?? 0 };
}

/** PRD 7.2: campaigns grouped under their agency with agency-level totals. Not paginated. */
export async function listCampaignsGroupedByAgency(query: CampaignListQuery): Promise<AgencyGroup[]> {
  const where = and(...buildConditions(query));
  const rows = await baseQuery(db)
    .where(where)
    .orderBy(agencies.name, orderBy(sortColumns, query.sort, query.dir, "campaignDate"))
    .limit(2000);

  const groups = new Map<string, AgencyGroup>();
  for (const r of rows) {
    const row = toCampaignRow(r);
    let g = groups.get(row.agencyId);
    if (!g) {
      g = {
        agencyId: row.agencyId,
        agencyName: row.agencyName,
        campaignCount: 0,
        totalCampaignValue: "0.00",
        totalAllocated: "0.00",
        totalOutstanding: "0.00",
        campaigns: [],
      };
      groups.set(row.agencyId, g);
    }
    g.campaignCount += 1;
    g.totalCampaignValue = money(Number(g.totalCampaignValue) + Number(row.agreedAmount));
    g.totalAllocated = money(Number(g.totalAllocated) + Number(row.allocatedAmount));
    g.totalOutstanding = money(Number(g.totalOutstanding) + Number(row.outstandingAmount));
    g.campaigns.push(row);
  }
  return [...groups.values()];
}

export async function getCampaign(id: string): Promise<CampaignDetail> {
  const [[r], allocations] = await Promise.all([baseQuery(db).where(eq(campaigns.id, id)).limit(1), listAllocationsFor({ campaignId: id })]);
  if (!r) throw notFound("Campaign");
  return { ...toCampaignRow(r), allocations };
}

async function assertActiveAgency(dbx: DbOrTx, agencyId: string) {
  const [a] = await dbx.select({ status: agencies.status }).from(agencies).where(eq(agencies.id, agencyId)).limit(1);
  if (!a) throw badRequest("agency_not_found", "Selected agency does not exist", "agencyId");
  if (a.status !== "active") throw unprocessable("agency_inactive", "This agency is inactive. Reactivate it first.", "agencyId");
}

/**
 * Every page must belong to the campaign's agency. New pages must be active; pages the
 * campaign already uses (keepIds) may stay even if they were marked inactive since.
 */
async function assertPagesForAgency(dbx: DbOrTx, agencyId: string, pageIds: string[], keepIds: string[] = []) {
  const found = await dbx
    .select({ id: pages.id, name: pages.name, status: pages.status, agencyId: pages.agencyId })
    .from(pages)
    .where(inArray(pages.id, pageIds));
  const byId = new Map(found.map((p) => [p.id, p]));
  for (const id of pageIds) {
    const p = byId.get(id);
    if (!p) throw badRequest("page_not_found", "One of the selected pages does not exist", "pageIds");
    // A page belongs to one agency; a campaign can only use its own agency's pages.
    if (p.agencyId === null) {
      throw unprocessable("page_unassigned", `${p.name} has no agency yet. Open the page and assign its agency first.`, "pageIds");
    }
    if (p.agencyId !== agencyId) {
      throw unprocessable("page_agency_mismatch", `${p.name} belongs to a different agency. Pick only this agency's pages.`, "pageIds");
    }
    if (p.status !== "active" && !keepIds.includes(id)) {
      throw unprocessable("page_inactive", `${p.name} is inactive. Reactivate it first.`, "pageIds");
    }
  }
}

async function currentPageIds(dbx: DbOrTx, campaignId: string): Promise<string[]> {
  const rows = await dbx
    .select({ pageId: campaignPages.pageId })
    .from(campaignPages)
    .where(eq(campaignPages.campaignId, campaignId))
    .orderBy(asc(campaignPages.position));
  return rows.map((r) => r.pageId);
}

async function setCampaignPages(dbx: DbOrTx, campaignId: string, pageIds: string[]) {
  await dbx.delete(campaignPages).where(eq(campaignPages.campaignId, campaignId));
  await dbx.insert(campaignPages).values(pageIds.map((pageId, position) => ({ campaignId, pageId, position })));
}

export async function createCampaign(actor: Actor, input: CampaignInput, ip: string | null): Promise<CampaignRow> {
  return db.transaction(async (tx) => {
    await assertActiveAgency(tx, input.agencyId);
    await assertPagesForAgency(tx, input.agencyId, input.pageIds);
    const code = await nextCode(tx, "campaign");
    const [c] = await tx
      .insert(campaigns)
      .values({
        code,
        agencyId: input.agencyId,
        pageId: input.pageIds[0]!,
        name: input.name ?? null,
        campaignDate: input.campaignDate,
        description: input.description ?? null,
        postUrl: input.postUrl ?? null,
        agreedAmount: input.agreedAmount,
        dueDate: input.dueDate ?? null,
        remarks: input.remarks ?? null,
        createdById: actor?.id ?? null,
      })
      .returning();
    if (!c) throw new Error("Insert returned no row");
    await setCampaignPages(tx, c.id, input.pageIds);
    const [r] = await baseQuery(tx).where(eq(campaigns.id, c.id)).limit(1);
    const row = toCampaignRow(r!);
    await writeAudit(tx, actor, { entity: "campaign", recordId: c.id, recordCode: c.code, action: "create", after: row, ip });
    return row;
  });
}

export async function updateCampaign(
  actor: Actor,
  id: string,
  input: CampaignUpdateInput,
  ip: string | null,
): Promise<CampaignRow> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(campaigns).where(eq(campaigns.id, id)).for("update").limit(1);
    if (!existing) throw notFound("Campaign");
    if (existing.status === "cancelled") throw unprocessable("campaign_cancelled", "A cancelled campaign cannot be edited");

    const [beforeJoined] = await baseQuery(tx).where(eq(campaigns.id, id)).limit(1);
    const before = toCampaignRow(beforeJoined!);
    const allocated = Number(before.allocatedAmount);

    if (input.agencyId && input.agencyId !== existing.agencyId && allocated > 0) {
      throw unprocessable(
        "agency_locked",
        "This campaign has payments allocated, so its agency cannot change. Reverse the allocations first.",
        "agencyId",
      );
    }
    if (input.agreedAmount !== undefined && Number(input.agreedAmount) < allocated) {
      throw unprocessable(
        "amount_below_allocated",
        `Agreed amount cannot be less than the ₹${allocated.toFixed(2)} already allocated to this campaign`,
        "agreedAmount",
      );
    }
    const nextAgency = input.agencyId ?? existing.agencyId;
    const existingPageIds = await currentPageIds(tx, id);
    const nextPageIds = input.pageIds ?? existingPageIds;
    const pagesChanged = nextPageIds.join() !== existingPageIds.join();
    if (nextAgency !== existing.agencyId) await assertActiveAgency(tx, nextAgency);
    if (nextAgency !== existing.agencyId || pagesChanged) {
      await assertPagesForAgency(tx, nextAgency, nextPageIds, existingPageIds);
    }
    const campaignDate = input.campaignDate ?? existing.campaignDate;
    const dueDate = input.dueDate === undefined ? existing.dueDate : input.dueDate;
    if (dueDate && dueDate < campaignDate) {
      throw badRequest("due_before_campaign", "Due date cannot be before the campaign date", "dueDate");
    }

    const patch: Partial<typeof campaigns.$inferInsert> = { updatedAt: new Date() };
    if (input.agencyId !== undefined) patch.agencyId = input.agencyId;
    if (pagesChanged) patch.pageId = nextPageIds[0]!;
    if (input.name !== undefined) patch.name = input.name ?? null;
    if (input.campaignDate !== undefined) patch.campaignDate = input.campaignDate;
    if (input.description !== undefined) patch.description = input.description ?? null;
    if (input.postUrl !== undefined) patch.postUrl = input.postUrl ?? null;
    if (input.agreedAmount !== undefined) patch.agreedAmount = input.agreedAmount;
    if (input.dueDate !== undefined) patch.dueDate = input.dueDate;
    if (input.remarks !== undefined) patch.remarks = input.remarks ?? null;

    await tx.update(campaigns).set(patch).where(eq(campaigns.id, id));
    if (pagesChanged) await setCampaignPages(tx, id, nextPageIds);
    const [afterJoined] = await baseQuery(tx).where(eq(campaigns.id, id)).limit(1);
    const after = toCampaignRow(afterJoined!);
    const changes = diff({ ...before, updatedAt: "" }, { ...after, updatedAt: "" });
    await writeAudit(tx, actor, { entity: "campaign", recordId: id, recordCode: existing.code, action: "update", ...changes, ip });
    return after;
  });
}

/** PRD 12: financial records are cancelled with a reason, never deleted. */
export async function cancelCampaign(actor: Actor, id: string, reason: string, ip: string | null): Promise<CampaignRow> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(campaigns).where(eq(campaigns.id, id)).for("update").limit(1);
    if (!existing) throw notFound("Campaign");
    if (existing.status === "cancelled") throw unprocessable("already_cancelled", "This campaign is already cancelled");
    const [j] = await baseQuery(tx).where(eq(campaigns.id, id)).limit(1);
    if (Number(j!.allocated) > 0) {
      throw unprocessable(
        "has_allocations",
        "This campaign has payments allocated to it. Reverse those allocations before cancelling.",
      );
    }
    await tx
      .update(campaigns)
      .set({ status: "cancelled", cancelReason: reason, cancelledAt: new Date(), cancelledById: actor?.id ?? null, updatedAt: new Date() })
      .where(eq(campaigns.id, id));
    const [afterJoined] = await baseQuery(tx).where(eq(campaigns.id, id)).limit(1);
    const after = toCampaignRow(afterJoined!);
    await writeAudit(tx, actor, {
      entity: "campaign",
      recordId: id,
      recordCode: existing.code,
      action: "cancel",
      before: { status: "active" },
      after: { status: "cancelled" },
      reason,
      ip,
    });
    return after;
  });
}
