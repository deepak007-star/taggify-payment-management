import { Router } from "express";
import { and, count, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import { auditListQuerySchema, type AuditRow, type Paginated } from "@taggify/shared";
import { db } from "../../db/client.js";
import { auditLogs } from "../../db/schema.js";
import { handler } from "../../lib/http.js";
import { offsetOf } from "../../lib/list.js";
import { requireSuperAdmin } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

export const auditRouter = Router();

/** PRD 12 / 4.1: Super Admin reviews who changed what, when, and why. */
auditRouter.get(
  "/",
  requireSuperAdmin,
  validate("query", auditListQuerySchema),
  handler(async (_req, res) => {
    const q = res.locals.query;
    const conditions: SQL[] = [];
    if (q.entity) conditions.push(eq(auditLogs.entity, q.entity));
    if (q.actorId) conditions.push(eq(auditLogs.actorId, q.actorId));
    if (q.recordId) conditions.push(eq(auditLogs.recordCode, q.recordId));
    if (q.dateFrom) conditions.push(gte(auditLogs.createdAt, new Date(`${q.dateFrom}T00:00:00+05:30`)));
    if (q.dateTo) conditions.push(lte(auditLogs.createdAt, new Date(`${q.dateTo}T23:59:59.999+05:30`)));
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, [total]] = await Promise.all([
      db.select().from(auditLogs).where(where).orderBy(desc(auditLogs.createdAt)).limit(q.pageSize).offset(offsetOf(q.page, q.pageSize)),
      db.select({ n: count() }).from(auditLogs).where(where),
    ]);
    const body: Paginated<AuditRow> = {
      items: rows.map((r) => ({
        id: r.id,
        actorId: r.actorId,
        actorName: r.actorName,
        entity: r.entity as AuditRow["entity"],
        recordId: r.recordId,
        recordCode: r.recordCode,
        action: r.action,
        before: r.before,
        after: r.after,
        reason: r.reason,
        ip: r.ip,
        createdAt: r.createdAt.toISOString(),
      })),
      page: q.page,
      pageSize: q.pageSize,
      total: total?.n ?? 0,
    };
    res.json(body);
  }),
);
