import { z } from "zod";
import { isoDateSchema, uuidSchema } from "./common";

/** Dashboard date presets (PRD 10). Custom uses dateFrom/dateTo. */
export const DATE_PRESETS = ["today", "this_week", "this_month", "previous_month", "financial_year", "custom", "all"] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export const DATE_PRESET_LABELS: Record<DatePreset, string> = {
  today: "Today",
  this_week: "This week",
  this_month: "This month",
  previous_month: "Previous month",
  financial_year: "Financial year",
  custom: "Custom range",
  all: "All time",
};

export const dashboardQuerySchema = z.object({
  preset: z.enum(DATE_PRESETS).default("this_month"),
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  agencyId: uuidSchema.optional(),
  pageId: uuidSchema.optional(),
});
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

/** Resolve a preset to a concrete [from, to] range; null means unbounded. */
export function resolvePreset(preset: DatePreset, today: string, custom?: { dateFrom?: string; dateTo?: string }): { from: string | null; to: string | null } {
  const d = new Date(`${today}T00:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "this_week": {
      const day = (d.getUTCDay() + 6) % 7; // Monday = 0
      const start = new Date(d);
      start.setUTCDate(d.getUTCDate() - day);
      const end = new Date(start);
      end.setUTCDate(start.getUTCDate() + 6);
      return { from: iso(start), to: iso(end) };
    }
    case "this_month":
      return { from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))) };
    case "previous_month":
      return { from: iso(new Date(Date.UTC(y, m - 1, 1))), to: iso(new Date(Date.UTC(y, m, 0))) };
    case "financial_year": {
      const startYear = m >= 3 ? y : y - 1;
      return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
    }
    case "custom":
      return { from: custom?.dateFrom ?? null, to: custom?.dateTo ?? null };
    case "all":
    default:
      return { from: null, to: null };
  }
}
