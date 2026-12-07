import { Router } from "express";
import { sql } from "drizzle-orm";
import { dashboardQuerySchema, financialYearRange, todayInBusinessTimezone, type SummaryTotals } from "@taggify/shared";
import { validate } from "../../middleware/validate.js";
import { getDashboard } from "./dashboard.js";
import { db } from "../../db/client.js";
import { campaigns, paymentAllocations, payments } from "../../db/schema.js";
import { businessToday, money } from "../../lib/balances.js";
import { handler } from "../../lib/http.js";
import { requirePermission } from "../../middleware/auth.js";

export const summaryRouter = Router();

/** PRD 10: filtered dashboard. Mounted at /api/summary/dashboard. */
summaryRouter.get(
  "/dashboard",
  requirePermission("campaign.view", "payment.view"),
  validate("query", dashboardQuerySchema),
  handler(async (_req, res) => {
    res.json(await getDashboard(res.locals.query));
  }),
);

/**
 * Home screen totals (DESIGN.md 7.1, unfiltered). The full dashboard with date, agency
 * and page filters arrives with Phase 5; this endpoint is the foundation for it.
 */
summaryRouter.get(
  "/",
  requirePermission("campaign.view", "payment.view"),
  handler(async (_req, res) => {
    const today = todayInBusinessTimezone();
    const monthStart = `${today.slice(0, 7)}-01`;
    const fy = financialYearRange(today);

    const cQuery = db
      .execute<{
        campaign_count: string;
        total_value: string;
        total_allocated: string;
        total_overdue: string;
        unpaid: string;
        partial: string;
        paid: string;
        overdue: string;
      }>(sql`
      WITH c AS (
        SELECT ${campaigns.agreedAmount} AS agreed, ${campaigns.dueDate} AS due_date,
          COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
            WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active'), 0) AS allocated
        FROM ${campaigns} WHERE ${campaigns.status} = 'active'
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
      .execute<{ unallocated: string; this_month: string; this_fy: string }>(sql`
      SELECT
        COALESCE(SUM(${payments.amountReceived} - COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
          WHERE ${paymentAllocations.paymentId} = ${payments.id} AND ${paymentAllocations.status} = 'active'), 0)), 0)::numeric(14,2) AS unallocated,
        COALESCE(SUM(${payments.amountReceived}) FILTER (WHERE ${payments.paymentDate} >= ${monthStart}::date), 0)::numeric(14,2) AS this_month,
        COALESCE(SUM(${payments.amountReceived}) FILTER (WHERE ${payments.paymentDate} BETWEEN ${fy.from}::date AND ${fy.to}::date), 0)::numeric(14,2) AS this_fy
      FROM ${payments} WHERE ${payments.status} = 'active'`)
      .then((r) => r.rows);
    const [[c], [p]] = await Promise.all([cQuery, pQuery]);

    const totalValue = Number(c?.total_value ?? 0);
    const totalAllocated = Number(c?.total_allocated ?? 0);
    const body: SummaryTotals = {
      totalCampaignValue: money(totalValue),
      totalAllocated: money(totalAllocated),
      totalOutstanding: money(totalValue - totalAllocated),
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
    res.json(body);
  }),
);
