import { z } from "zod";
import { PAYMENT_MODES, TRANSACTION_STATUSES } from "../statuses";
import {
  isoDateSchema,
  listQuerySchema,
  moneySchema,
  optionalText,
  reasonSchema,
  uuidSchema,
} from "./common";

export const allocationLineSchema = z.object({
  campaignId: uuidSchema,
  amount: moneySchema,
});
export type AllocationLine = z.infer<typeof allocationLineSchema>;

export const paymentInputSchema = z.object({
  agencyId: uuidSchema,
  paymentDate: isoDateSchema,
  amountReceived: moneySchema,
  paymentMode: z.enum(PAYMENT_MODES).optional(),
  bankAccount: optionalText(200),
  utr: optionalText(100),
  remarks: optionalText(2000),
  /** Required when the UTR already exists on another payment. */
  utrOverrideReason: optionalText(500),
  /** Optional allocations saved in the same transaction as the payment. */
  allocations: z.array(allocationLineSchema).optional(),
});
export type PaymentInput = z.infer<typeof paymentInputSchema>;

export const paymentUpdateSchema = z.object({
  paymentDate: isoDateSchema.optional(),
  amountReceived: moneySchema.optional(),
  paymentMode: z.enum(PAYMENT_MODES).nullable().optional(),
  bankAccount: optionalText(200),
  utr: optionalText(100),
  remarks: optionalText(2000),
  utrOverrideReason: optionalText(500),
});
export type PaymentUpdateInput = z.infer<typeof paymentUpdateSchema>;

export const paymentListQuerySchema = listQuerySchema.extend({
  agencyId: uuidSchema.optional(),
  status: z.enum(TRANSACTION_STATUSES).optional(),
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
  /** Only payments with unallocated > 0. */
  withUnallocated: z.coerce.boolean().optional(),
});
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;

/** Body of POST /payments/:id/allocations. Lines are added to existing active allocations. */
export const allocateSchema = z.object({
  allocations: z.array(allocationLineSchema).min(1, "Add at least one allocation"),
});
export type AllocateInput = z.infer<typeof allocateSchema>;

export const reverseAllocationSchema = z.object({ reason: reasonSchema });
export type ReverseAllocationInput = z.infer<typeof reverseAllocationSchema>;
