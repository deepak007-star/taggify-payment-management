import { Router } from "express";
import { z } from "zod";
import { pageBatchInputSchema, pageInputSchema, pageListQuerySchema, pageUpdateSchema, uuidSchema } from "@taggify/shared";
import { actorOf, clientIp, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { handler } from "../../lib/http.js";
import { createPage, createPages, getPage, listPages, searchPageOptions, updatePage } from "./service.js";

export const pagesRouter = Router();
const idParams = z.object({ id: uuidSchema });

pagesRouter.get(
  "/",
  requirePermission("page.view"),
  validate("query", pageListQuerySchema),
  handler(async (_req, res) => {
    res.json(await listPages(res.locals.query));
  }),
);

pagesRouter.get(
  "/options",
  validate("query", z.object({ q: z.string().trim().max(200).optional(), include: uuidSchema.optional(), agencyId: uuidSchema.optional() })),
  handler(async (_req, res) => {
    const auth = res.locals.auth!;
    if (!auth.can("page.view") && !auth.can("campaign.view")) {
      res.status(403).json({ error: { code: "forbidden", message: "You do not have permission to do this" } });
      return;
    }
    res.json(await searchPageOptions(res.locals.query.q, res.locals.query.include, res.locals.query.agencyId));
  }),
);

pagesRouter.post(
  "/",
  requirePermission("page.create"),
  validate("body", pageInputSchema),
  handler(async (req, res) => {
    res.status(201).json(await createPage(actorOf(res), res.locals.body, clientIp(req)));
  }),
);

pagesRouter.post(
  "/batch",
  requirePermission("page.create"),
  validate("body", pageBatchInputSchema),
  handler(async (req, res) => {
    res.status(201).json(await createPages(actorOf(res), res.locals.body, clientIp(req)));
  }),
);

pagesRouter.get(
  "/:id",
  requirePermission("page.view"),
  validate("params", idParams),
  handler(async (_req, res) => {
    res.json(await getPage(res.locals.params.id));
  }),
);

pagesRouter.patch(
  "/:id",
  requirePermission("page.edit"),
  validate("params", idParams),
  validate("body", pageUpdateSchema),
  handler(async (req, res) => {
    res.json(await updatePage(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);
