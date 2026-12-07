import { Router } from "express";
import { z } from "zod";
import { agencyInputSchema, agencyListQuerySchema, agencyUpdateSchema, mergeAgencySchema, uuidSchema } from "@taggify/shared";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { forbidden } from "../../lib/errors.js";
import { handler } from "../../lib/http.js";
import { createAgency, getAgency, listAgencies, mergeAgency, searchAgencyOptions, updateAgency } from "./service.js";

export const agenciesRouter = Router();
const idParams = z.object({ id: uuidSchema });

agenciesRouter.get(
  "/",
  requirePermission("agency.view"),
  validate("query", agencyListQuerySchema),
  handler(async (_req, res) => {
    res.json(await listAgencies(res.locals.query));
  }),
);

/** Picker options; anyone who can view campaigns or payments needs these. */
agenciesRouter.get(
  "/options",
  validate("query", z.object({ q: z.string().trim().max(200).optional(), include: uuidSchema.optional() })),
  handler(async (_req, res) => {
    const auth = res.locals.auth!;
    if (!auth.can("agency.view") && !auth.can("campaign.view") && !auth.can("payment.view")) {
      res.status(403).json({ error: { code: "forbidden", message: "You do not have permission to do this" } });
      return;
    }
    res.json(await searchAgencyOptions(res.locals.query.q, res.locals.query.include));
  }),
);

agenciesRouter.post(
  "/",
  requirePermission("agency.create"),
  validate("body", agencyInputSchema),
  handler(async (req, res) => {
    if (res.locals.body.pages?.length && !res.locals.auth!.can("page.create")) {
      throw forbidden("You do not have permission to do this (page.create)");
    }
    res.status(201).json(await createAgency(actorOf(res), res.locals.body, clientIp(req)));
  }),
);

agenciesRouter.get(
  "/:id",
  requirePermission("agency.view"),
  validate("params", idParams),
  handler(async (_req, res) => {
    res.json(await getAgency(res.locals.params.id));
  }),
);

agenciesRouter.patch(
  "/:id",
  requirePermission("agency.edit"),
  validate("params", idParams),
  validate("body", agencyUpdateSchema),
  handler(async (req, res) => {
    res.json(await updateAgency(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);

/** Merge requires both edit and delete rights: it retires one record and rewrites references. */
agenciesRouter.post(
  "/:id/merge",
  requirePermission("agency.edit", "agency.delete"),
  validate("params", idParams),
  validate("body", mergeAgencySchema),
  handler(async (req, res) => {
    const { targetAgencyId, reason } = res.locals.body;
    res.json(await mergeAgency(actorOf(res), res.locals.params.id, targetAgencyId, reason, clientIp(req)));
  }),
);
