import { Router } from "express";
import { z } from "zod";
import { REPORT_TYPES, reportExportQuerySchema, reportQuerySchema } from "@taggify/shared";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAudit } from "../../lib/audit.js";
import { db } from "../../db/client.js";
import { handler } from "../../lib/http.js";
import { toCsv, toPdf, toXlsx } from "./export.js";
import { buildReport } from "./service.js";

export const reportsRouter = Router();
const typeParams = z.object({ type: z.enum(REPORT_TYPES) });

reportsRouter.get(
  "/:type",
  requirePermission("report.view"),
  validate("params", typeParams),
  validate("query", reportQuerySchema),
  handler(async (_req, res) => {
    res.json(await buildReport(res.locals.params.type, res.locals.query));
  }),
);

reportsRouter.get(
  "/:type/export",
  requirePermission("report.view", "report.export"),
  validate("params", typeParams),
  validate("query", reportExportQuerySchema),
  handler(async (req, res) => {
    const { format, ...query } = res.locals.query;
    const report = await buildReport(res.locals.params.type, query);
    const stamp = report.generatedAt.slice(0, 10);
    const base = `${report.title.replace(/[^A-Za-z0-9]+/g, "_")}_${stamp}`;
    await writeAudit(db, actorOf(res), {
      entity: "session",
      recordId: res.locals.auth!.user.id,
      action: `export_${report.type}_${format}`,
      after: { filters: report.filters, rows: report.rows.length },
      ip: clientIp(req),
    });
    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${base}.csv"`);
      res.send(toCsv(report));
      return;
    }
    if (format === "xlsx") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${base}.xlsx"`);
      res.send(await toXlsx(report));
      return;
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${base}.pdf"`);
    res.send(await toPdf(report));
  }),
);
