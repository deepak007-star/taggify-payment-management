import { Router } from "express";
import { z } from "zod";
import {
  createUserSchema,
  setPermissionsSchema,
  setUserStatusSchema,
  updateUserSchema,
  userListQuerySchema,
  uuidSchema,
} from "@taggify/shared";
import { actorOf, clientIp, requireSuperAdmin } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { handler } from "../../lib/http.js";
import {
  createUser,
  deleteUser,
  getUser,
  listUsers,
  setPermissions,
  setUserStatus,
  updateUser,
} from "./service.js";

export const usersRouter = Router();

// PRD 4.2: Admin never manages users, roles or permissions.
usersRouter.use(requireSuperAdmin);

const idParams = z.object({ id: uuidSchema });

usersRouter.get(
  "/",
  validate("query", userListQuerySchema),
  handler(async (_req, res) => {
    res.json(await listUsers(res.locals.query));
  }),
);

usersRouter.post(
  "/",
  validate("body", createUserSchema),
  handler(async (req, res) => {
    res.status(201).json(await createUser(actorOf(res), res.locals.body, clientIp(req)));
  }),
);

usersRouter.get(
  "/:id",
  validate("params", idParams),
  handler(async (_req, res) => {
    res.json(await getUser(res.locals.params.id));
  }),
);

usersRouter.patch(
  "/:id",
  validate("params", idParams),
  validate("body", updateUserSchema),
  handler(async (req, res) => {
    res.json(await updateUser(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);

usersRouter.post(
  "/:id/status",
  validate("params", idParams),
  validate("body", setUserStatusSchema),
  handler(async (req, res) => {
    res.json(await setUserStatus(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);

usersRouter.put(
  "/:id/permissions",
  validate("params", idParams),
  validate("body", setPermissionsSchema),
  handler(async (req, res) => {
    res.json(await setPermissions(actorOf(res), res.locals.params.id, res.locals.body, clientIp(req)));
  }),
);

usersRouter.delete(
  "/:id",
  validate("params", idParams),
  validate("body", z.object({ reason: z.string().trim().max(500).optional() }).default({})),
  handler(async (req, res) => {
    await deleteUser(actorOf(res), res.locals.params.id, res.locals.body.reason, clientIp(req));
    res.status(204).end();
  }),
);
