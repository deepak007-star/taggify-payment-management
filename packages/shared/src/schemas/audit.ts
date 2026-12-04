import { z } from "zod";
import { isoDateSchema, listQuerySchema, uuidSchema } from "./common";

export const AUDIT_ENTITIES = ["user", "permissions", "agency", "page", "campaign", "payment", "allocation", "attachment", "session"] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];

export const auditListQuerySchema = listQuerySchema.extend({
  entity: z.enum(AUDIT_ENTITIES).optional(),
  actorId: uuidSchema.optional(),
  recordId: z.string().trim().max(100).optional(),
  dateFrom: isoDateSchema.optional(),
  dateTo: isoDateSchema.optional(),
});
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;

export type AuditRow = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  entity: AuditEntity;
  recordId: string;
  recordCode: string | null;
  action: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  ip: string | null;
  createdAt: string;
};
