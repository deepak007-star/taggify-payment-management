import { z } from "zod";
import { PAYMENT_STATUSES, TRANSACTION_STATUSES } from "../statuses";
import {
  isoDateSchema,
  listQuerySchema,
  moneySchema,
  optionalText,
  optionalUrl,
  reasonSchema,
  uuidSchema,
} from "./common";

export const MAX_CAMPAIGN_PAGES = 20;

/** The pages a campaign runs on. One agreed amount covers all of them. */
const pageIdsSchema = z
  .array(uuidSchema)
  .max(MAX_CAMPAIGN_PAGES, `Up to ${MAX_CAMPAIGN_PAGES} pages per campaign`);

const uniqueIds = (ids: string[]) => [...new Set(ids)];

export const campaignInputSchema = z
  .object({
    agencyId: uuidSchema,
    /** Older single-page form of pageIds, still accepted. */
    pageId: uuidSchema.optional(),
    pageIds: pageIdsSchema.optional(),
    name: optionalText(200),
    campaignDate: isoDateSchema,
    description: optionalText(5000),
    postUrl: optionalUrl,
    agreedAmount: moneySchema,
    dueDate: isoDateSchema.optional().or(z.literal("").transform(() => undefined)),
    remarks: optionalText(2000),
  })
  .refine((v) => !v.dueDate || v.dueDate >= v.campaignDate, {
    message: "Due date cannot be before the campaign date",
    path: ["dueDate"],
  })
  .refine((v) => (v.pageIds?.length ?? 0) > 0 || !!v.pageId, {
    message: "Select at least one page",
    path: ["pageIds"],
  })
  .transform(({ pageId, pageIds, ...rest }) => ({
    ...rest,
    pageIds: uniqueIds(pageIds?.length ? pageIds : [pageId!]),
  }));
export type CampaignInput = z.infer<typeof campaignInputSchema>;

/** Agency cannot change once a campaign has allocations; the service enforces that. */
export const campaignUpdateSchema = z
  .object({
  agencyId: uuidSchema.optional(),
  /** Older single-page form of pageIds, still accepted. Either one replaces the campaign's pages. */
  pageId: uuidSchema.optional(),
  pageIds: pageIdsSchema.min(1, "Select at least one page").optional(),
  name: optionalText(200),
  campaignDate: isoDateSchema.optional(),
  description: optionalText(5000),
  postUrl: optionalUrl,
  agreedAmount: moneySchema.optional(),
  dueDate: isoDateSchema.nullable().optional().or(z.literal("").transform(() => null)),
  remarks: optionalText(2000),
  })
  .transform(({ pageId, pageIds, ...rest }) => ({
    ...rest,
    pageIds: pageIds?.length ? uniqueIds(pageIds) : pageId ? [pageId] : undefined,
  }));
export type CampaignUpdateInput = z.infer<typeof campaignUpdateSchema>;

export const cancelSchema = z.object({ reason: reasonSchema });
export type CancelInput = z.infer<typeof cancelSchema>;

export const campaignListQuerySchema = listQuerySchema.extend({
  agencyId: uuidSchema.optional(),
  pageId: uuidSchema.optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  overdue: z.coerce.boolean().optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  /** Only campaigns with outstanding > 0; used by the allocation panel. */
  withOutstanding: z.coerce.boolean().optional(),
  groupByAgency: z.coerce.boolean().optional(),
});
export type CampaignListQuery = z.infer<typeof campaignListQuerySchema>;
