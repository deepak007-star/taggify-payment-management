import { Router } from "express";
import { z } from "zod";
import { allocateSchema, cancelSchema, paymentInputSchema, paymentListQuerySchema, paymentUpdateSchema, uuidSchema } from "@taggify/shared";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { handler } from "../../lib/http.js";
import { allocate } from "../allocations/service.js";
import { cancelPayment, createPayment, getPayment, listPayments, updatePayment } from "./service.js";

export const paymentsRouter = Router();
const idParams = z.object({ id: uuidSchema });

paymentsRouter.get(
  "/",
  requirePermission("payment.view"),
  validate("query", paymentListQuerySchema),
  handler(async (_req, res) => {
    res.json(await listPayments(res.locals.query));
  }),
);

paymentsRouter.post(
  "/",
  requirePermission("payment.create"),
  validate("body", paymentInputSchema),
  handler(async (req, res) => {
    const auth = res.locals.auth!;
    if (res.locals.body.allocations?.length && !auth.can("allocation.create")) {
      res.status(403).json({ error: { code: "forbidden", message: "You can record payments but not allocate them" } });
      return;
    }
    res.status(201).json(await createPayment(actorOf(res), res.locals.body, clientIp(req)));
  }),
);

paymentsRouter.get(
  "/:id",
  requirePermission("payment.view"),
  validate("params", idParams),
  handler(async (_req, res) => {
    res.json(await getPayment(res.locals.params.id));
  }),
);

paymentsRouter.patch(
  "/:id",
  requirePermission("payment.edit"),
  validate("params", idParams),
  validate("body", paymentUpdateSchema),
  handler(async (req, res) => {
    res.json(await updatePayment(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);

paymentsRouter.post(
  "/:id/cancel",
  requirePermission("payment.delete"),
  validate("params", idParams),
  validate("body", cancelSchema),
  handler(async (req, res) => {
    res.json(await cancelPayment(actorOf(res), res.locals.params.id, res.locals.body.reason, clientIp(req)));
  }),
);

paymentsRouter.post(
  "/:id/allocations",
  requirePermission("allocation.create"),
  validate("params", idParams),
  validate("body", allocateSchema),
  handler(async (req, res) => {
    const created = await allocate(actorOf(res), res.locals.params.id, res.locals.body.allocations, clientIp(req));
    res.status(201).json({ allocations: created, payment: await getPayment(res.locals.params.id) });
  }),
);
