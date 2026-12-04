import cookieParser from "cookie-parser";
import express from "express";
import { attachSession } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { agenciesRouter } from "./modules/agencies/routes.js";
import { allocationsRouter } from "./modules/allocations/routes.js";
import { attachmentsRouter } from "./modules/attachments/routes.js";
import { auditRouter } from "./modules/audit/routes.js";
import { reportsRouter } from "./modules/reports/routes.js";
import { authRouter } from "./modules/auth/routes.js";
import { campaignsRouter } from "./modules/campaigns/routes.js";
import { pagesRouter } from "./modules/pages/routes.js";
import { paymentsRouter } from "./modules/payments/routes.js";
import { summaryRouter } from "./modules/summary/routes.js";
import { usersRouter } from "./modules/users/routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(attachSession);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/agencies", agenciesRouter);
  app.use("/api/pages", pagesRouter);
  app.use("/api/campaigns", campaignsRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/allocations", allocationsRouter);
  app.use("/api/summary", summaryRouter);
  app.use("/api/reports", reportsRouter);
  app.use("/api/audit", auditRouter);
  app.use("/api", attachmentsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "not_found", message: "Route not found" } });
  });
  app.use(errorHandler);
  return app;
}
