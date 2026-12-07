import { z } from "zod";
import { RECORD_STATUSES } from "../statuses";
import { listQuerySchema, optionalText, requiredText } from "./common";
import { MAX_PAGES_PER_BATCH, pageBatchItemSchema } from "./page";

export const agencyInputSchema = z.object({
  name: requiredText(200, "Enter the agency name"),
  contactPerson: optionalText(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  phone: optionalText(40),
  notes: optionalText(2000),
  /** Set to true to save even though a similarly named agency exists. */
  confirmDuplicate: z.boolean().optional(),
  /** Pages to create together with a new agency (needs page.create). Not used on update. */
  pages: z.array(pageBatchItemSchema).max(MAX_PAGES_PER_BATCH).optional(),
});
export type AgencyInput = z.infer<typeof agencyInputSchema>;

export const agencyUpdateSchema = agencyInputSchema.omit({ pages: true }).partial().extend({
  status: z.enum(RECORD_STATUSES).optional(),
});
export type AgencyUpdateInput = z.infer<typeof agencyUpdateSchema>;

export const agencyListQuerySchema = listQuerySchema.extend({
  status: z.enum(RECORD_STATUSES).optional(),
});
export type AgencyListQuery = z.infer<typeof agencyListQuerySchema>;

/** Normalise a name for duplicate detection: lowercase, no punctuation, collapsed spaces. */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\b(pvt|private|ltd|limited|llp|inc|co|company|the)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
