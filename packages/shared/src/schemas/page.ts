import { z } from "zod";
import { PLATFORMS, RECORD_STATUSES } from "../statuses";
import { listQuerySchema, optionalText, requiredText } from "./common";

export const pageInputSchema = z.object({
  name: requiredText(200, "Enter the page name"),
  platform: z.enum(PLATFORMS).optional(),
  handle: optionalText(500),
  notes: optionalText(2000),
});
export type PageInput = z.infer<typeof pageInputSchema>;

export const pageUpdateSchema = pageInputSchema.partial().extend({
  status: z.enum(RECORD_STATUSES).optional(),
});
export type PageUpdateInput = z.infer<typeof pageUpdateSchema>;

export const pageListQuerySchema = listQuerySchema.extend({
  status: z.enum(RECORD_STATUSES).optional(),
  platform: z.enum(PLATFORMS).optional(),
});
export type PageListQuery = z.infer<typeof pageListQuerySchema>;
