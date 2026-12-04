import { z } from "zod";
import { PAYMENT_STATUSES } from "../statuses";
import { isoDateSchema, uuidSchema } from "./common";

/** The seven reports from PRD 11. */
export const REPORT_TYPES = ["agency", "campaign", "payment", "outstanding", "unallocated", "date", "page"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_META: Record<ReportType, { title: string; description: string; dateBasis: "campaign" | "payment" | "both" | "none" }> = {
  agency: { title: "Agency-wise Report", description: "Campaigns, allocations, payments and outstanding for each agency.", dateBasis: "campaign" },
  campaign: { title: "Campaign-wise Report", description: "Agreed amount, allocated payments and outstanding by campaign.", dateBasis: "campaign" },
  payment: { title: "Payment Report", description: "Payment transactions and their allocations.", dateBasis: "payment" },
  outstanding: { title: "Outstanding Report", description: "Campaigns with pending balances.", dateBasis: "campaign" },
  unallocated: { title: "Unallocated Payments Report", description: "Payments awaiting allocation or partly unallocated.", dateBasis: "payment" },
  date: { title: "Date-wise Report", description: "Campaigns by campaign date and payments by payment date, day by day.", dateBasis: "both" },
  page: { title: "Page-wise Report", description: "Campaign value and outstanding grouped by page.", dateBasis: "campaign" },
};

export const EXPORT_FORMATS = ["xlsx", "csv", "pdf"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const reportQuerySchema = z.object({
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  agencyId: uuidSchema.optional(),
  pageId: uuidSchema.optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  overdueOnly: z.coerce.boolean().optional(),
});
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export const reportExportQuerySchema = reportQuerySchema.extend({
  format: z.enum(EXPORT_FORMATS),
});
export type ReportExportQuery = z.infer<typeof reportExportQuerySchema>;

/** A report is a titled table; every column says how to format and align its values. */
export type ReportColumn = {
  key: string;
  label: string;
  kind: "text" | "money" | "date" | "int" | "status";
};

export type ReportResult = {
  type: ReportType;
  title: string;
  dateBasis: string;
  generatedAt: string;
  currency: "INR";
  filters: { label: string; value: string }[];
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  /** Totals for money and int columns, keyed by column key. */
  totals: Record<string, string | number>;
};
