import { Router } from "express";
import { z } from "zod";
import { reverseAllocationSchema, uuidSchema } from "@taggify/shared";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { handler } from "../../lib/http.js";
import { reverseAllocation } from "./service.js";

export const allocationsRouter = Router();

allocationsRouter.post(
  "/:id/reverse",
  requirePermission("allocation.reverse"),
  validate("params", z.object({ id: uuidSchema })),
  validate("body", reverseAllocationSchema),
  handler(async (req, res) => {
    res.json(await reverseAllocation(actorOf(res), res.locals.params.id, res.locals.body.reason, clientIp(req)));
  }),
);
