import { sql, type SQL } from "drizzle-orm";
import {
  formatDate,
  PAYMENT_STATUS_LABELS,
  REPORT_META,
  type PaymentStatus,
  type ReportColumn,
  type ReportQuery,
  type ReportResult,
  type ReportType,
} from "@taggify/shared";
import { db } from "../../db/client.js";
import { agencies, campaignPages, campaigns, pages, paymentAllocations, payments } from "../../db/schema.js";
import { businessToday, campaignPageCount, money } from "../../lib/balances.js";

type Row = Record<string, string | number | null>;

/** Reusable scoped CTEs: campaigns and payments with derived balances, after filters. */
function scopes(q: ReportQuery) {
  const c: SQL[] = [sql`${campaigns.status} = 'active'`];
  const p: SQL[] = [sql`${payments.status} = 'active'`];
  if (q.dateFrom) { c.push(sql`${campaigns.campaignDate} >= ${q.dateFrom}::date`); p.push(sql`${payments.paymentDate} >= ${q.dateFrom}::date`); }
  if (q.dateTo) { c.push(sql`${campaigns.campaignDate} <= ${q.dateTo}::date`); p.push(sql`${payments.paymentDate} <= ${q.dateTo}::date`); }
  if (q.agencyId) { c.push(sql`${campaigns.agencyId} = ${q.agencyId}`); p.push(sql`${payments.agencyId} = ${q.agencyId}`); }
  // Page filter: campaigns that run on that page (any of their pages).
  if (q.pageId) c.push(sql`EXISTS (SELECT 1 FROM ${campaignPages} fp WHERE fp.campaign_id = ${campaigns.id} AND fp.page_id = ${q.pageId})`);

  const campaignCte = sql`
    c AS (
      SELECT ${campaigns.id} AS id, ${campaigns.code} AS code, ${campaigns.name} AS name, ${campaigns.agencyId} AS agency_id, ${campaigns.pageId} AS page_id,
        ${campaignPageCount} AS page_count,
        ${campaigns.campaignDate} AS campaign_date, ${campaigns.dueDate} AS due_date, ${campaigns.agreedAmount} AS agreed,
        COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
          WHERE ${paymentAllocations.campaignId} = ${campaigns.id} AND ${paymentAllocations.status} = 'active'), 0) AS allocated
      FROM ${campaigns} WHERE ${sql.join(c, sql` AND `)}
    )`;
  const paymentCte = sql`
    p AS (
      SELECT ${payments.id} AS id, ${payments.code} AS code, ${payments.agencyId} AS agency_id, ${payments.paymentDate} AS payment_date,
        ${payments.amountReceived} AS received, ${payments.paymentMode} AS mode, ${payments.utr} AS utr,
        COALESCE((SELECT SUM(${paymentAllocations.amount}) FROM ${paymentAllocations}
          WHERE ${paymentAllocations.paymentId} = ${payments.id} AND ${paymentAllocations.status} = 'active'), 0) AS allocated
      FROM ${payments} WHERE ${sql.join(p, sql` AND `)}
    )`;
  const statusExpr = sql`CASE WHEN allocated <= 0 THEN 'unpaid' WHEN allocated >= agreed THEN 'paid' ELSE 'partially_paid' END`;
  const overdueExpr = sql`(due_date IS NOT NULL AND due_date < ${businessToday} AND agreed - allocated > 0)`;
  const statusFilter: SQL[] = [];
  if (q.paymentStatus) statusFilter.push(sql`${statusExpr} = ${q.paymentStatus}`);
  if (q.overdueOnly) statusFilter.push(overdueExpr);
  const campaignStatusWhere = statusFilter.length ? sql`WHERE ${sql.join(statusFilter, sql` AND `)}` : sql``;
  return { campaignCte, paymentCte, statusExpr, overdueExpr, campaignStatusWhere };
}

const col = (key: string, label: string, kind: ReportColumn["kind"] = "text"): ReportColumn => ({ key, label, kind });

async function rows<T extends Record<string, unknown>>(query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  return result.rows as unknown as T[];
}

async function filterLabels(q: ReportQuery) {
  const labels: { label: string; value: string }[] = [];
  if (q.dateFrom || q.dateTo) labels.push({ label: "Date range", value: `${q.dateFrom ? formatDate(q.dateFrom) : "…"} – ${q.dateTo ? formatDate(q.dateTo) : "…"}` });
  if (q.agencyId) {
    const [a] = await rows<{ name: string; code: string }>(sql`SELECT name, code FROM ${agencies} WHERE id = ${q.agencyId}`);
    if (a) labels.push({ label: "Agency", value: `${a.name} (${a.code})` });
  }
  if (q.pageId) {
    const [p] = await rows<{ name: string; code: string }>(sql`SELECT name, code FROM ${pages} WHERE id = ${q.pageId}`);
    if (p) labels.push({ label: "Page", value: `${p.name} (${p.code})` });
  }
  if (q.paymentStatus) labels.push({ label: "Payment status", value: PAYMENT_STATUS_LABELS[q.paymentStatus] });
  if (q.overdueOnly) labels.push({ label: "Overdue", value: "Only overdue campaigns" });
  return labels;
}

function totalsFor(columns: ReportColumn[], data: Row[]): Record<string, string | number> {
  const totals: Record<string, string | number> = {};
  for (const c of columns) {
    if (c.kind === "money") totals[c.key] = money(data.reduce((s, r) => s + Number(r[c.key] ?? 0), 0));
    if (c.kind === "int") totals[c.key] = data.reduce((s, r) => s + Number(r[c.key] ?? 0), 0);
  }
  return totals;
}

export async function buildReport(type: ReportType, q: ReportQuery): Promise<ReportResult> {
  const s = scopes(q);
  let columns: ReportColumn[] = [];
  let data: Row[] = [];

  switch (type) {
    case "agency": {
      columns = [col("code", "Agency ID"), col("name", "Agency"), col("campaigns", "Campaigns", "int"), col("value", "Campaign value", "money"),
        col("allocated", "Allocated", "money"), col("outstanding", "Outstanding", "money"), col("received", "Payments received", "money"), col("unallocated", "Unallocated", "money")];
      data = await rows(sql`
        WITH ${s.campaignCte}, ${s.paymentCte}, cf AS (SELECT * FROM c ${s.campaignStatusWhere})
        SELECT a.code, a.name,
          (SELECT COUNT(*) FROM cf WHERE cf.agency_id = a.id)::int AS campaigns,
          COALESCE((SELECT SUM(agreed) FROM cf WHERE cf.agency_id = a.id), 0)::numeric(14,2) AS value,
          COALESCE((SELECT SUM(allocated) FROM cf WHERE cf.agency_id = a.id), 0)::numeric(14,2) AS allocated,
          COALESCE((SELECT SUM(agreed - allocated) FROM cf WHERE cf.agency_id = a.id), 0)::numeric(14,2) AS outstanding,
          COALESCE((SELECT SUM(received) FROM p WHERE p.agency_id = a.id), 0)::numeric(14,2) AS received,
          COALESCE((SELECT SUM(received - allocated) FROM p WHERE p.agency_id = a.id), 0)::numeric(14,2) AS unallocated
        FROM ${agencies} a
        WHERE EXISTS (SELECT 1 FROM cf WHERE cf.agency_id = a.id) OR EXISTS (SELECT 1 FROM p WHERE p.agency_id = a.id)
        ORDER BY a.name`);
      break;
    }
    case "campaign":
    case "outstanding": {
      columns = [col("code", "Campaign ID"), col("agency", "Agency"), col("name", "Campaign"), col("page", "Pages"), col("campaign_date", "Campaign date", "date"),
        col("due_date", "Due date", "date"), col("agreed", "Agreed", "money"), col("allocated", "Allocated", "money"), col("outstanding", "Outstanding", "money"), col("status", "Status", "status")];
      const extra = type === "outstanding" ? sql`AND agreed - allocated > 0` : sql``;
      data = await rows(sql`
        WITH ${s.campaignCte}, cf AS (SELECT * FROM c ${s.campaignStatusWhere})
        SELECT cf.code, a.name AS agency, cf.name,
          (SELECT STRING_AGG(cpg.name, ', ' ORDER BY cp.position, cpg.name) FROM ${campaignPages} cp JOIN ${pages} cpg ON cpg.id = cp.page_id
            WHERE cp.campaign_id = cf.id) AS page,
          cf.campaign_date, cf.due_date, cf.agreed, cf.allocated,
          (cf.agreed - cf.allocated)::numeric(14,2) AS outstanding,
          CASE WHEN cf.allocated <= 0 THEN 'unpaid' WHEN cf.allocated >= cf.agreed THEN 'paid' ELSE 'partially_paid' END
            || CASE WHEN cf.due_date IS NOT NULL AND cf.due_date < ${businessToday} AND cf.agreed - cf.allocated > 0 THEN '+overdue' ELSE '' END AS status
        FROM cf JOIN ${agencies} a ON a.id = cf.agency_id
        WHERE TRUE ${extra}
        ORDER BY a.name, cf.campaign_date, cf.code`);
      break;
    }
    case "payment": {
      columns = [col("code", "Payment ID"), col("agency", "Agency"), col("payment_date", "Payment date", "date"), col("received", "Received", "money"),
        col("allocated", "Allocated", "money"), col("unallocated", "Unallocated", "money"), col("mode", "Mode"), col("utr", "UTR / Txn ID"), col("allocations", "Allocated to")];
      data = await rows(sql`
        WITH ${s.paymentCte}
        SELECT p.code, a.name AS agency, p.payment_date, p.received, p.allocated, (p.received - p.allocated)::numeric(14,2) AS unallocated, p.mode, p.utr,
          (SELECT STRING_AGG(cc.code || ' ' || pa.amount::text, ', ' ORDER BY cc.code) FROM ${paymentAllocations} pa JOIN ${campaigns} cc ON cc.id = pa.campaign_id
            WHERE pa.payment_id = p.id AND pa.status = 'active') AS allocations
        FROM p JOIN ${agencies} a ON a.id = p.agency_id
        ORDER BY p.payment_date DESC, p.code`);
      break;
    }
    case "unallocated": {
      columns = [col("code", "Payment ID"), col("agency", "Agency"), col("payment_date", "Payment date", "date"), col("received", "Received", "money"),
        col("allocated", "Allocated", "money"), col("unallocated", "Unallocated", "money"), col("utr", "UTR / Txn ID")];
      data = await rows(sql`
        WITH ${s.paymentCte}
        SELECT p.code, a.name AS agency, p.payment_date, p.received, p.allocated, (p.received - p.allocated)::numeric(14,2) AS unallocated, p.utr
        FROM p JOIN ${agencies} a ON a.id = p.agency_id
        WHERE p.received - p.allocated > 0
        ORDER BY p.payment_date, p.code`);
      break;
    }
    case "date": {
      columns = [col("day", "Date", "date"), col("campaigns", "Campaigns booked", "int"), col("campaign_value", "Campaign value", "money"),
        col("payments", "Payments received", "int"), col("received", "Amount received", "money")];
      data = await rows(sql`
        WITH ${s.campaignCte}, ${s.paymentCte}, cf AS (SELECT * FROM c ${s.campaignStatusWhere}),
        days AS (SELECT campaign_date AS day FROM cf UNION SELECT payment_date FROM p)
        SELECT d.day,
          (SELECT COUNT(*) FROM cf WHERE cf.campaign_date = d.day)::int AS campaigns,
          COALESCE((SELECT SUM(agreed) FROM cf WHERE cf.campaign_date = d.day), 0)::numeric(14,2) AS campaign_value,
          (SELECT COUNT(*) FROM p WHERE p.payment_date = d.day)::int AS payments,
          COALESCE((SELECT SUM(received) FROM p WHERE p.payment_date = d.day), 0)::numeric(14,2) AS received
        FROM days d ORDER BY d.day`);
      break;
    }
    case "page": {
      columns = [col("code", "Page ID"), col("name", "Page"), col("agency", "Agency"), col("platform", "Platform"), col("campaigns", "Campaigns", "int"),
        col("value", "Campaign value", "money"), col("allocated", "Allocated", "money"), col("outstanding", "Outstanding", "money")];
      // A campaign on several pages gives each page an equal share, so the totals still match
      // the campaign totals. With a page filter, only that page's row is shown.
      data = await rows(sql`
        WITH ${s.campaignCte}, cf AS (SELECT * FROM c ${s.campaignStatusWhere})
        SELECT pg.code, pg.name, ag.name AS agency, pg.platform, COUNT(cf.id)::int AS campaigns,
          COALESCE(SUM(cf.agreed / cf.page_count), 0)::numeric(14,2) AS value,
          COALESCE(SUM(cf.allocated / cf.page_count), 0)::numeric(14,2) AS allocated,
          COALESCE(SUM((cf.agreed - cf.allocated) / cf.page_count), 0)::numeric(14,2) AS outstanding
        FROM cf JOIN ${campaignPages} cp ON cp.campaign_id = cf.id JOIN ${pages} pg ON pg.id = cp.page_id
          LEFT JOIN ${agencies} ag ON ag.id = pg.agency_id
        ${q.pageId ? sql`WHERE pg.id = ${q.pageId}` : sql``}
        GROUP BY pg.id, pg.code, pg.name, ag.name, pg.platform ORDER BY ag.name, pg.name`);
      break;
    }
  }

  // Normalise money columns to "123.45" strings and status codes to labels.
  for (const r of data) {
    for (const c of columns) {
      if (c.kind === "money") r[c.key] = money(r[c.key] as string | number | null);
      if (c.kind === "status" && typeof r[c.key] === "string") {
        const [st, od] = (r[c.key] as string).split("+");
        r[c.key] = `${PAYMENT_STATUS_LABELS[st as PaymentStatus] ?? st}${od ? " · Overdue" : ""}`;
      }
    }
  }

  const meta = REPORT_META[type];
  return {
    type,
    title: meta.title,
    dateBasis: meta.dateBasis === "campaign" ? "Campaign date" : meta.dateBasis === "payment" ? "Payment date" : meta.dateBasis === "both" ? "Campaign date for campaigns, payment date for payments" : "—",
    generatedAt: new Date().toISOString(),
    currency: "INR",
    filters: await filterLabels(q),
    columns,
    rows: data,
    totals: totalsFor(columns, data),
  };
}
