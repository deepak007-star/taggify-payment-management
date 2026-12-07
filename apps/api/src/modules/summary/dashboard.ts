import { sql, type SQL } from "drizzle-orm";
import {
  DATE_PRESET_LABELS,
  financialYearRange,
  formatDate,
  resolvePreset,
  todayInBusinessTimezone,
  type AgencyOutstandingRow,
  type Dashboard,
  type MonthlyTrendRow,
  type PageBreakdownRow,
  type DashboardQuery,
  type SummaryTotals,
} from "@taggify/shared";
import { db } from "../../db/client.js";
import { agencies, campaignPages, campaigns, pages, paymentAllocations, payments } from "../../db/schema.js";
import { businessToday, campaignPageCount, money } from "../../lib/balances.js";

/**
 * PRD 10. Campaign figures (value, outstanding, overdue, status counts) are scoped by campaign
 * date; payment figures (allocated, unallocated, received) by payment date. Agency and page
 * filters apply to both. "Allocated" counts allocations whose payment falls in the range.
 */
export async function getDashboard(query: DashboardQuery): Promise<Dashboard> {
  const today = todayInBusinessTimezone();
  const { from, to } = resolvePreset(query.preset, today, query);
  const monthStart = `${today.slice(0, 7)}-01`;
  const fy = financialYearRange(today);

  const campaignScope: SQL[] = [sql`${campaigns.status} = 'active'`];
  const paymentScope: SQL[] = [sql`${payments.status} = 'active'`];
  if (from) {
    campaignScope.push(sql`${campaigns.campaignDate} >= ${from}::date`);
    paymentScope.push(sql`${payments.paymentDate} >= ${from}::date`);
  }
  if (to) {
    campaignScope.push(sql`${campaigns.campaignDate} <= ${to}::date`);
    paymentScope.push(sql`${payments.paymentDate} <= ${to}::date`);
  }
  if (query.agencyId) {
    campaignScope.push(sql`${campaigns.agencyId} = ${query.agencyId}`);
    paymentScope.push(sql`${payments.agencyId} = ${query.agencyId}`);
  }
  // Page filter: campaigns that run on that page (any of their pages), with their full amounts.
  const onPage = (campaignIdSql: SQL) =>
    sql`EXISTS (SELECT 1 FROM ${campaignPages} fp WHERE fp.campaign_id = ${campaignIdSql} AND fp.page_id = ${query.pageId!})`;
  if (query.pageId) campaignScope.push(onPage(sql`${campaigns.id}`));
  const cWhere = sql.join(campaignScope, sql` AND `);
  const pWhere = sql.join(paymentScope, sql` AND `);

  // Page filter on payments: only allocations to campaigns on that page count.
  const allocPageJoin = query.pageId
    ? sql`JOIN ${campaigns} pc ON pc.id = ${paymentAllocations.campaignId} AND ${onPage(sql`pc.id`)}`
    : sql``;

  // The five reads are independent: start them all, then wait once.
  const cQuery = db
    .execute<{
      campaign_count: string; total_value: string; total_allocated: string; total_overdue: string;
      unpaid: string; partial: string; paid: string; overdue: string;
    }>(sql`
      WITH c AS (
        SELECT ${campaigns.agreedAmount} AS agreed, ${campaigns.dueDate} AS due_date,
          COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
            WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active'), 0) AS allocated
        FROM ${campaigns} WHERE ${cWhere}
      )
      SELECT COUNT(*)::int AS campaign_count,
        COALESCE(SUM(agreed), 0)::numeric(14,2) AS total_value,
        COALESCE(SUM(allocated), 0)::numeric(14,2) AS total_allocated,
        COALESCE(SUM(agreed - allocated) FILTER (WHERE due_date IS NOT NULL AND due_date < ${businessToday} AND agreed - allocated > 0), 0)::numeric(14,2) AS total_overdue,
        COUNT(*) FILTER (WHERE allocated <= 0)::int AS unpaid,
        COUNT(*) FILTER (WHERE allocated > 0 AND allocated < agreed)::int AS partial,
        COUNT(*) FILTER (WHERE allocated >= agreed)::int AS paid,
        COUNT(*) FILTER (WHERE due_date IS NOT NULL AND due_date < ${businessToday} AND agreed - allocated > 0)::int AS overdue
      FROM c`)
    .then((r) => r.rows);

  const pQuery = db
    .execute<{ allocated_in_range: string; unallocated: string; this_month: string; this_fy: string }>(sql`
      SELECT
        COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations} ${allocPageJoin}
           WHERE ${paymentAllocations.status} = 'active' AND ${paymentAllocations.paymentId} IN (SELECT ${payments.id} FROM ${payments} WHERE ${pWhere})), 0)::numeric(14,2) AS allocated_in_range,
        COALESCE((SELECT SUM(${payments.amountReceived} - COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
           WHERE ${paymentAllocations.paymentId} = ${payments.id} AND ${paymentAllocations.status} = 'active'), 0)) FROM ${payments} WHERE ${pWhere}), 0)::numeric(14,2) AS unallocated,
        COALESCE((SELECT SUM(${payments.amountReceived}) FROM ${payments} WHERE ${payments.status} = 'active' AND ${payments.paymentDate} >= ${monthStart}::date
           ${query.agencyId ? sql`AND ${payments.agencyId} = ${query.agencyId}` : sql``}), 0)::numeric(14,2) AS this_month,
        COALESCE((SELECT SUM(${payments.amountReceived}) FROM ${payments} WHERE ${payments.status} = 'active' AND ${payments.paymentDate} BETWEEN ${fy.from}::date AND ${fy.to}::date
           ${query.agencyId ? sql`AND ${payments.agencyId} = ${query.agencyId}` : sql``}), 0)::numeric(14,2) AS this_fy`)
    .then((r) => r.rows);

  const byAgencyQuery = db
    .execute<{ agency_id: string; agency_name: string; campaign_count: string; total_value: string; total_allocated: string }>(sql`
      SELECT ${agencies.id} AS agency_id, ${agencies.name} AS agency_name, COUNT(${campaigns.id})::int AS campaign_count,
        COALESCE(SUM(${campaigns.agreedAmount}), 0)::numeric(14,2) AS total_value,
        COALESCE(SUM((SELECT COALESCE(SUM(${paymentAllocations.amount}), 0) FROM ${paymentAllocations}
          WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active')), 0)::numeric(14,2) AS total_allocated
      FROM ${campaigns} JOIN ${agencies} ON ${agencies.id} = ${campaigns.agencyId}
      WHERE ${cWhere}
      GROUP BY ${agencies.id}, ${agencies.name}`)
    .then((r) => r.rows);

  // Trend: 12 months ending at the range end (or this month). Honours agency/page filters, not the range start.
  const trendEnd = `${(to && to < today ? to : today).slice(0, 7)}-01`;
  const trendAgency = query.agencyId ? sql`AND ${campaigns.agencyId} = ${query.agencyId}` : sql``;
  const trendPage = query.pageId ? sql`AND ${onPage(sql`${campaigns.id}`)}` : sql``;
  const trendPayAgency = query.agencyId ? sql`AND ${payments.agencyId} = ${query.agencyId}` : sql``;
  const trendQuery = db
    .execute<{ month: string; booked: string; received: string }>(sql`
      WITH months AS (
        SELECT generate_series(${trendEnd}::date - interval '11 months', ${trendEnd}::date, interval '1 month')::date AS m
      )
      SELECT to_char(months.m, 'YYYY-MM') AS month,
        COALESCE((SELECT SUM(${campaigns.agreedAmount}) FROM ${campaigns}
          WHERE ${campaigns.status} = 'active' AND date_trunc('month', ${campaigns.campaignDate}) = months.m ${trendAgency} ${trendPage}), 0)::numeric(14,2) AS booked,
        COALESCE((SELECT SUM(${payments.amountReceived}) FROM ${payments}
          WHERE ${payments.status} = 'active' AND date_trunc('month', ${payments.paymentDate}) = months.m ${trendPayAgency}), 0)::numeric(14,2) AS received
      FROM months ORDER BY months.m`)
    .then((r) => r.rows);

  // A campaign on several pages gives each page an equal share, so page bars add up to the total.
  const pageQuery = db
    .execute<{ page_id: string; page_name: string; total_value: string; total_allocated: string }>(sql`
      SELECT ${pages.id} AS page_id, ${pages.name} AS page_name,
        COALESCE(SUM(${campaigns.agreedAmount} / ${campaignPageCount}), 0)::numeric(14,2) AS total_value,
        COALESCE(SUM((SELECT COALESCE(SUM(${paymentAllocations.amount}), 0) FROM ${paymentAllocations}
          WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active') / ${campaignPageCount}), 0)::numeric(14,2) AS total_allocated
      FROM ${campaigns}
        JOIN ${campaignPages} ON ${campaignPages.campaignId} = ${campaigns.id}
        JOIN ${pages} ON ${pages.id} = ${campaignPages.pageId}
      WHERE ${cWhere} ${query.pageId ? sql`AND ${pages.id} = ${query.pageId}` : sql``}
      GROUP BY ${pages.id}, ${pages.name}
      ORDER BY total_value DESC
      LIMIT 10`)
    .then((r) => r.rows);

  const [[c], [p], byAgency, trendRows, pageRows] = await Promise.all([cQuery, pQuery, byAgencyQuery, trendQuery, pageQuery]);
  const monthlyTrend: MonthlyTrendRow[] = trendRows.map((r) => ({ month: r.month, booked: money(r.booked), received: money(r.received) }));
  const pageBreakdown: PageBreakdownRow[] = pageRows.map((r) => ({
    pageId: r.page_id,
    pageName: r.page_name,
    totalCampaignValue: money(r.total_value),
    totalOutstanding: money(Number(r.total_value) - Number(r.total_allocated)),
  }));

  const agencyRows: AgencyOutstandingRow[] = byAgency.map((r) => ({
    agencyId: r.agency_id,
    agencyName: r.agency_name,
    campaignCount: Number(r.campaign_count),
    totalCampaignValue: money(r.total_value),
    totalOutstanding: money(Number(r.total_value) - Number(r.total_allocated)),
  }));

  const totalValue = Number(c?.total_value ?? 0);
  const totalAllocatedToCampaigns = Number(c?.total_allocated ?? 0);
  const totals: SummaryTotals = {
    totalCampaignValue: money(totalValue),
    totalAllocated: money(p?.allocated_in_range),
    totalOutstanding: money(totalValue - totalAllocatedToCampaigns),
    totalUnallocated: money(p?.unallocated),
    totalOverdue: money(c?.total_overdue),
    campaignCount: Number(c?.campaign_count ?? 0),
    unpaidCount: Number(c?.unpaid ?? 0),
    partiallyPaidCount: Number(c?.partial ?? 0),
    paidCount: Number(c?.paid ?? 0),
    overdueCount: Number(c?.overdue ?? 0),
    receivedThisMonth: money(p?.this_month),
    receivedThisFinancialYear: money(p?.this_fy),
  };

  const label =
    query.preset === "custom"
      ? `${from ? formatDate(from) : "…"} – ${to ? formatDate(to) : "…"}`
      : query.preset === "all"
        ? "All time"
        : `${DATE_PRESET_LABELS[query.preset]} (${formatDate(from!)} – ${formatDate(to!)})`;

  return {
    range: { from, to, label },
    totals,
    agencyOutstanding: [...agencyRows].filter((a) => Number(a.totalOutstanding) > 0).sort((a, b) => Number(b.totalOutstanding) - Number(a.totalOutstanding)).slice(0, 10),
    topAgenciesByValue: [...agencyRows].sort((a, b) => Number(b.totalCampaignValue) - Number(a.totalCampaignValue)).slice(0, 10),
    monthlyTrend,
    pageBreakdown,
  };
}
