import { hash, verify } from "@node-rs/argon2";
import { and, eq, isNull } from "drizzle-orm";
import type { ChangePasswordInput, LoginInput, PermissionKey } from "@taggify/shared";
import { db } from "../../db/client.js";
import { users } from "../../db/schema.js";
import { writeAudit } from "../../lib/audit.js";
import { AppError, badRequest } from "../../lib/errors.js";
import { createSession, revokeUserSessions, type SessionUser } from "../../lib/sessions.js";
import { loadPermissions } from "../../middleware/auth.js";

const INVALID = () => new AppError(401, "invalid_credentials", "Email or password is incorrect");

export async function login(
  input: LoginInput,
  meta: { userAgent?: string | null; ip?: string | null },
): Promise<{ user: SessionUser; token: string; expiresAt: Date; permissions: PermissionKey[] }> {
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, input.email), isNull(users.deletedAt)))
    .limit(1);

  if (!user) throw INVALID();
  const ok = await verify(user.passwordHash, input.password);
  if (!ok) throw INVALID();

  if (user.status === "suspended") {
    throw new AppError(403, "account_suspended", "This account is suspended. Contact a Super Admin.");
  }
  if (user.status === "deactivated") {
    throw new AppError(403, "account_deactivated", "This account has been deactivated.");
  }

  const { token, expiresAt } = await createSession(user.id, meta);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await writeAudit(db, { id: user.id, name: user.name }, {
    entity: "session",
    recordId: user.id,
    action: "login",
    ip: meta.ip ?? null,
  });
  const permissions = [...(await loadPermissions(user))];
  return { user, token, expiresAt, permissions };
}

export async function changePassword(user: SessionUser, input: ChangePasswordInput): Promise<void> {
  const ok = await verify(user.passwordHash, input.currentPassword);
  if (!ok) throw badRequest("invalid_password", "Current password is incorrect", "currentPassword");
  const passwordHash = await hash(input.newPassword);
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, user.id));
  // Sign out other devices; the current browser signs in again with the new password.
  await revokeUserSessions(user.id);
  await writeAudit(db, { id: user.id, name: user.name }, {
    entity: "user",
    recordId: user.id,
    action: "change_password",
  });
}
