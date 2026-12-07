import type { NextFunction, Request, RequestHandler, Response } from "express";
import { eq } from "drizzle-orm";
import { ALL_PERMISSIONS, isPermissionKey, type PermissionKey } from "@taggify/shared";
import { db } from "../db/client.js";
import { userPermissions } from "../db/schema.js";
import { forbidden, unauthorised } from "../lib/errors.js";
import { resolveSession, SESSION_COOKIE, type SessionUser } from "../lib/sessions.js";

export type AuthContext = {
  sessionId: string;
  token: string;
  user: SessionUser;
  permissions: Set<PermissionKey>;
  can: (key: PermissionKey) => boolean;
};

declare module "express-serve-static-core" {
  interface Locals {
    auth?: AuthContext;
  }
}

export async function loadPermissions(user: SessionUser): Promise<Set<PermissionKey>> {
  if (user.role === "super_admin") return new Set(ALL_PERMISSIONS);
  const rows = await db
    .select({ key: userPermissions.permissionKey })
    .from(userPermissions)
    .where(eq(userPermissions.userId, user.id));
  return new Set(rows.map((r) => r.key).filter(isPermissionKey));
}

/** Attaches res.locals.auth when a valid session cookie is present; never fails the request. */
export const attachSession: RequestHandler = async (req, res, next) => {
  try {
    const token = (req.cookies as Record<string, string | undefined>)[SESSION_COOKIE];
    if (!token) return next();
    const resolved = await resolveSession(token);
    if (!resolved) return next();
    const permissions =
      resolved.user.role === "super_admin" ? new Set(ALL_PERMISSIONS) : new Set(resolved.permissionKeys.filter(isPermissionKey));
    res.locals.auth = {
      sessionId: resolved.sessionId,
      token,
      user: resolved.user,
      permissions,
      can: (key) => permissions.has(key),
    };
    next();
  } catch (err) {
    next(err);
  }
};

export function requireAuth(_req: Request, res: Response, next: NextFunction): void {
  if (!res.locals.auth) return next(unauthorised());
  next();
}

/** Backend enforcement of PRD 4.3: the route runs only if the user holds every listed permission. */
export function requirePermission(...keys: PermissionKey[]): RequestHandler {
  return (_req, res, next) => {
    const auth = res.locals.auth;
    if (!auth) return next(unauthorised());
    const missing = keys.filter((k) => !auth.can(k));
    if (missing.length > 0) {
      return next(forbidden(`You do not have permission to do this (${missing.join(", ")})`));
    }
    next();
  };
}

export const requireSuperAdmin: RequestHandler = (_req, res, next) => {
  const auth = res.locals.auth;
  if (!auth) return next(unauthorised());
  if (auth.user.role !== "super_admin") return next(forbidden("Only a Super Admin can do this"));
  next();
};

/** Convenience for services: who is acting, for audit rows. */
export function actorOf(res: Response): { id: string; name: string } {
  const auth = res.locals.auth;
  if (!auth) throw unauthorised();
  return { id: auth.user.id, name: auth.user.name };
}

export function clientIp(req: Request): string | null {
  return req.ip ?? null;
}
