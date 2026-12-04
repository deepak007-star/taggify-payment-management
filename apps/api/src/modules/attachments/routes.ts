import { Router } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { ATTACHMENT_MAX_BYTES, ATTACHMENT_MIME_TYPES, uuidSchema, type AttachmentRow } from "@taggify/shared";
import { db } from "../../db/client.js";
import { attachments, payments, users } from "../../db/schema.js";
import { writeAudit } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { handler } from "../../lib/http.js";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";

/**
 * Payment proof files (PRD 8, 12, 14). Stored on disk under apps/api/uploads with random
 * names; served only through this authenticated, permission-checked route.
 */
export const UPLOAD_ROOT = process.env.UPLOAD_DIR ? resolve(process.env.UPLOAD_DIR) : resolve(import.meta.dirname, "../../../uploads");
if (!existsSync(UPLOAD_ROOT)) mkdirSync(UPLOAD_ROOT, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_ROOT,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase().slice(0, 8)}`),
  }),
  limits: { fileSize: ATTACHMENT_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if ((ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.mimetype)) cb(null, true);
    else cb(new AppError(400, "unsupported_file", "Upload a JPG, PNG, WebP or PDF file", { field: "file" }));
  },
});

export const attachmentsRouter = Router();
const paymentParams = z.object({ paymentId: uuidSchema });
const idParams = z.object({ id: uuidSchema });

function toRow(a: typeof attachments.$inferSelect, uploadedByName: string | null): AttachmentRow {
  return { id: a.id, paymentId: a.paymentId, fileName: a.fileName, mimeType: a.mimeType, sizeBytes: a.sizeBytes, uploadedByName, createdAt: a.createdAt.toISOString() };
}

export async function listAttachments(paymentId: string): Promise<AttachmentRow[]> {
  const rows = await db
    .select({ a: attachments, uploadedByName: users.name })
    .from(attachments)
    .leftJoin(users, eq(users.id, attachments.uploadedById))
    .where(and(eq(attachments.paymentId, paymentId), isNull(attachments.deletedAt)))
    .orderBy(desc(attachments.createdAt));
  return rows.map((r) => toRow(r.a, r.uploadedByName));
}

attachmentsRouter.get(
  "/payments/:paymentId/attachments",
  requirePermission("attachment.view"),
  validate("params", paymentParams),
  handler(async (_req, res) => {
    res.json(await listAttachments(res.locals.params.paymentId));
  }),
);

attachmentsRouter.post(
  "/payments/:paymentId/attachments",
  requirePermission("attachment.upload"),
  validate("params", paymentParams),
  (req, res, next) => {
    upload.single("file")(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return next(new AppError(400, "file_too_large", "Files must be 10 MB or smaller", { field: "file" }));
      }
      next(err);
    });
  },
  handler(async (req, res) => {
    const file = req.file;
    if (!file) throw new AppError(400, "file_required", "Choose a file to upload", { field: "file" });
    const [payment] = await db.select({ id: payments.id, code: payments.code }).from(payments).where(eq(payments.id, res.locals.params.paymentId)).limit(1);
    if (!payment) {
      await unlink(file.path).catch(() => undefined);
      throw notFound("Payment");
    }
    const actor = actorOf(res);
    const row = await db.transaction(async (tx) => {
      const [a] = await tx
        .insert(attachments)
        .values({
          paymentId: payment.id,
          fileName: file.originalname.slice(0, 200),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storageKey: file.filename,
          uploadedById: actor.id,
        })
        .returning();
      await writeAudit(tx, actor, {
        entity: "attachment",
        recordId: a!.id,
        recordCode: payment.code,
        action: "upload",
        after: { paymentId: payment.id, fileName: a!.fileName, sizeBytes: a!.sizeBytes },
        ip: clientIp(req),
      });
      return a!;
    });
    res.status(201).json(toRow(row, actor.name));
  }),
);

attachmentsRouter.get(
  "/attachments/:id/file",
  requirePermission("attachment.view"),
  validate("params", idParams),
  handler(async (req, res) => {
    const [a] = await db.select().from(attachments).where(and(eq(attachments.id, res.locals.params.id), isNull(attachments.deletedAt))).limit(1);
    if (!a) throw notFound("Attachment");
    const path = join(UPLOAD_ROOT, a.storageKey);
    if (!existsSync(path)) throw notFound("File");
    res.setHeader("Content-Type", a.mimeType);
    res.setHeader("Content-Length", String(a.sizeBytes));
    res.setHeader("Cache-Control", "private, no-store");
    const disposition = req.query.download === "1" ? "attachment" : "inline";
    res.setHeader("Content-Disposition", `${disposition}; filename="${encodeURIComponent(a.fileName)}"`);
    createReadStream(path).pipe(res);
  }),
);

attachmentsRouter.delete(
  "/attachments/:id",
  requirePermission("attachment.delete"),
  validate("params", idParams),
  handler(async (req, res) => {
    const [a] = await db.select().from(attachments).where(and(eq(attachments.id, res.locals.params.id), isNull(attachments.deletedAt))).limit(1);
    if (!a) throw notFound("Attachment");
    const actor = actorOf(res);
    await db.transaction(async (tx) => {
      // Soft delete: the row stays for the audit trail; the bytes are removed.
      await tx.update(attachments).set({ deletedAt: new Date(), deletedById: actor.id }).where(eq(attachments.id, a.id));
      await writeAudit(tx, actor, { entity: "attachment", recordId: a.id, action: "delete", before: { fileName: a.fileName, paymentId: a.paymentId }, ip: clientIp(req) });
    });
    await unlink(join(UPLOAD_ROOT, a.storageKey)).catch(() => undefined);
    res.status(204).end();
  }),
);
