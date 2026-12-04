import { Router } from "express";
import rateLimit from "express-rate-limit";
import { changePasswordSchema, loginSchema, type Me } from "@taggify/shared";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { handler } from "../../lib/http.js";
import { clearSessionCookie, deleteSession, setSessionCookie } from "../../lib/sessions.js";
import { changePassword, login } from "./service.js";
import { toUserSummary } from "../users/service.js";

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "rate_limited", message: "Too many sign-in attempts. Try again in 15 minutes." } },
});

authRouter.post(
  "/login",
  loginLimiter,
  validate("body", loginSchema),
  handler(async (req, res) => {
    const { user, token, expiresAt, permissions } = await login(res.locals.body, {
      userAgent: req.get("user-agent"),
      ip: req.ip,
    });
    setSessionCookie(res, token, expiresAt);
    const body: Me = { user: toUserSummary(user), permissions };
    res.json(body);
  }),
);

authRouter.post(
  "/logout",
  handler(async (_req, res) => {
    const auth = res.locals.auth;
    if (auth) await deleteSession(auth.token);
    clearSessionCookie(res);
    res.status(204).end();
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  handler(async (_req, res) => {
    const auth = res.locals.auth!;
    const body: Me = { user: toUserSummary(auth.user), permissions: [...auth.permissions] };
    res.json(body);
  }),
);

authRouter.post(
  "/change-password",
  requireAuth,
  validate("body", changePasswordSchema),
  handler(async (_req, res) => {
    await changePassword(res.locals.auth!.user, res.locals.body);
    res.status(204).end();
  }),
);
