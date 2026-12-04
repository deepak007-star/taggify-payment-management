import { z } from "zod";
import { reasonSchema, uuidSchema } from "./common";

/** PRD 5: merge duplicate agencies through a controlled process that preserves history. */
export const mergeAgencySchema = z.object({
  /** The agency that stays. The one in the URL is folded into it and marked inactive. */
  targetAgencyId: uuidSchema,
  reason: reasonSchema,
});
export type MergeAgencyInput = z.infer<typeof mergeAgencySchema>;
