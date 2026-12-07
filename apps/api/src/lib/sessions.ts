import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { Response } from "express";
import { db } from "../db/client.js";
import { sessions, userPermissions, users } from "../db/schema.js";
import { env } from "../env.js";

export const SESSION_COOKIE = "taggify_session";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(
  userId: string,
  meta: { userAgent?: string | null; ip?: string | null },
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + env.SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    userAgent: meta.userAgent ?? null,
    ip: meta.ip ?? null,
  });
  return { token, expiresAt };
}

export type SessionUser = typeof users.$inferSelect;

/**
 * Resolves a cookie token to its live session, user and granted permission keys, or null.
 * This runs on every request, so it is a single query. Touches lastSeenAt at most once a minute.
 */
export async function resolveSession(token: string): Promise<{ sessionId: string; user: SessionUser; permissionKeys: string[] } | null> {
  const tokenHash = hashToken(token);
  const rows = await db
    .select({
      session: sessions,
      user: users,
      permissionKeys: sql<string[]>`COALESCE((SELECT array_agg(${userPermissions.permissionKey}::text) FROM ${userPermissions} WHERE ${userPermissions.userId} = ${users.id}), '{}'::text[])`,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.user.deletedAt || row.user.status !== "active") return null;

  if (Date.now() - row.session.lastSeenAt.getTime() > 60_000) {
    // Not awaited: the request should not wait for this bookkeeping write.
    db.update(sessions)
      .set({ lastSeenAt: new Date() })
      .where(eq(sessions.id, row.session.id))
      .catch((err) => console.error("Session touch failed", err));
  }
  return { sessionId: row.session.id, user: row.user, permissionKeys: row.permissionKeys };
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

/** Signs a user out everywhere: used when an account is suspended, deactivated or deleted. */
export async function revokeUserSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function purgeExpiredSessions(): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE,
    expires: expiresAt,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", secure: env.COOKIE_SECURE, path: "/" });
}
