import { Router } from "express";
import { z } from "zod";
import { campaignInputSchema, campaignListQuerySchema, campaignUpdateSchema, cancelSchema, uuidSchema } from "@taggify/shared";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { handler } from "../../lib/http.js";
import {
  cancelCampaign,
  createCampaign,
  getCampaign,
  listCampaigns,
  listCampaignsGroupedByAgency,
  updateCampaign,
} from "./service.js";

export const campaignsRouter = Router();
const idParams = z.object({ id: uuidSchema });

campaignsRouter.get(
  "/",
  requirePermission("campaign.view"),
  validate("query", campaignListQuerySchema),
  handler(async (_req, res) => {
    const query = res.locals.query;
    if (query.groupByAgency) {
      res.json({ groups: await listCampaignsGroupedByAgency(query) });
      return;
    }
    res.json(await listCampaigns(query));
  }),
);

campaignsRouter.post(
  "/",
  requirePermission("campaign.create"),
  validate("body", campaignInputSchema),
  handler(async (req, res) => {
    res.status(201).json(await createCampaign(actorOf(res), res.locals.body, clientIp(req)));
  }),
);

campaignsRouter.get(
  "/:id",
  requirePermission("campaign.view"),
  validate("params", idParams),
  handler(async (_req, res) => {
    res.json(await getCampaign(res.locals.params.id));
  }),
);

campaignsRouter.patch(
  "/:id",
  requirePermission("campaign.edit"),
  validate("params", idParams),
  validate("body", campaignUpdateSchema),
  handler(async (req, res) => {
    res.json(await updateCampaign(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);

campaignsRouter.post(
  "/:id/cancel",
  requirePermission("campaign.delete"),
  validate("params", idParams),
  validate("body", cancelSchema),
  handler(async (req, res) => {
    res.json(await cancelCampaign(actorOf(res), res.locals.params.id, res.locals.body.reason, clientIp(req)));
  }),
);
