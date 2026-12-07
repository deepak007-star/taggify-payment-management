import { z } from "zod";
import { PLATFORMS, RECORD_STATUSES } from "../statuses";
import { listQuerySchema, optionalText, requiredText, uuidSchema } from "./common";

/** Every page belongs to exactly one agency; campaigns for a page are always that agency's. */
export const pageInputSchema = z.object({
  agencyId: uuidSchema,
  name: requiredText(200, "Enter the page name"),
  platform: z.enum(PLATFORMS).optional(),
  handle: optionalText(500),
  notes: optionalText(2000),
});
export type PageInput = z.infer<typeof pageInputSchema>;

/** One page in a batch: the agency comes from the surrounding request. */
export const pageBatchItemSchema = pageInputSchema.omit({ agencyId: true });
export type PageBatchItem = z.infer<typeof pageBatchItemSchema>;

export const MAX_PAGES_PER_BATCH = 50;

/** Add several pages to one agency in a single request; all are saved or none. */
export const pageBatchInputSchema = z.object({
  agencyId: uuidSchema,
  pages: z.array(pageBatchItemSchema).min(1, "Add at least one page").max(MAX_PAGES_PER_BATCH),
});
export type PageBatchInput = z.infer<typeof pageBatchInputSchema>;

export const pageUpdateSchema = pageInputSchema.partial().extend({
  status: z.enum(RECORD_STATUSES).optional(),
});
export type PageUpdateInput = z.infer<typeof pageUpdateSchema>;

export const pageListQuerySchema = listQuerySchema.extend({
  status: z.enum(RECORD_STATUSES).optional(),
  platform: z.enum(PLATFORMS).optional(),
  agencyId: uuidSchema.optional(),
});
export type PageListQuery = z.infer<typeof pageListQuerySchema>;
