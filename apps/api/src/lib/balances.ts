import { sql, type SQL } from "drizzle-orm";
import { campaignPages, campaigns, paymentAllocations, payments } from "../db/schema.js";

/**
 * Derived balances (PRD 9, 17). Nothing here is stored; every figure is computed from
 * active allocations at query time so it can never drift from the source records.
 *
 * Business "today" is the Asia/Kolkata calendar date, used for the Overdue flag.
 */

export const businessToday: SQL = sql`(now() AT TIME ZONE 'Asia/Kolkata')::date`;

/** Sum of active allocations for the campaign row in scope. Correlated subquery. */
export const campaignAllocated: SQL<string> = sql<string>`COALESCE((
  SELECT SUM(${paymentAllocations.amount})
  FROM ${paymentAllocations}
  WHERE ${paymentAllocations.campaignId} = ${campaigns.id}
    AND ${paymentAllocations.status} = 'active'
), 0)::numeric(14,2)`;

export const campaignOutstanding: SQL<string> = sql<string>`(${campaigns.agreedAmount} - ${campaignAllocated})::numeric(14,2)`;

/** PRD 9.2: Unpaid / Partially Paid / Paid. Cancelled campaigns still report a status for history. */
export const campaignPaymentStatus: SQL<string> = sql<string>`CASE
  WHEN ${campaignAllocated} <= 0 THEN 'unpaid'
  WHEN ${campaignAllocated} >= ${campaigns.agreedAmount} THEN 'paid'
  ELSE 'partially_paid'
END`;

/** Overdue is a flag beside the status, only when a due date exists and has passed with a balance left. */
export const campaignIsOverdue: SQL<boolean> = sql<boolean>`(
  ${campaigns.status} = 'active'
  AND ${campaigns.dueDate} IS NOT NULL
  AND ${campaigns.dueDate} < ${businessToday}
  AND ${campaignOutstanding} > 0
)`;

/**
 * Number of pages the campaign row in scope runs on (at least 1). A campaign has one agreed
 * amount; page-wise figures give each of its pages an equal share so page totals add up to the
 * campaign total.
 */
export const campaignPageCount: SQL<string> = sql<string>`GREATEST((
  SELECT COUNT(*) FROM ${campaignPages} WHERE ${campaignPages.campaignId} = ${campaigns.id}
), 1)`;

/** Sum of active allocations for the payment row in scope. */
export const paymentAllocated: SQL<string> = sql<string>`COALESCE((
  SELECT SUM(${paymentAllocations.amount})
  FROM ${paymentAllocations}
  WHERE ${paymentAllocations.paymentId} = ${payments.id}
    AND ${paymentAllocations.status} = 'active'
), 0)::numeric(14,2)`;

export const paymentUnallocated: SQL<string> = sql<string>`(${payments.amountReceived} - ${paymentAllocated})::numeric(14,2)`;

/** Postgres returns numeric as text; make sure the shape is always "123.45". */
export function money(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "0.00";
  const n = typeof value === "number" ? value : Number(value);
  return n.toFixed(2);
}
