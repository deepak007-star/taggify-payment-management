import { hash } from "@node-rs/argon2";
import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import {
  ADMIN_GRANTABLE_PERMISSIONS,
  isPermissionKey,
  type CreateUserInput,
  type Paginated,
  type PermissionKey,
  type SetPermissionsInput,
  type SetUserStatusInput,
  type UpdateUserInput,
  type UserDetail,
  type UserListQuery,
  type UserSummary,
} from "@taggify/shared";
import { db, type DbOrTx } from "../../db/client.js";
import { userPermissions, users } from "../../db/schema.js";
import { diff, writeAudit, type Actor } from "../../lib/audit.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { iso } from "../../lib/http.js";
import { revokeUserSessions } from "../../lib/sessions.js";

type UserRecord = typeof users.$inferSelect;

export function toUserSummary(u: UserRecord): UserSummary {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    deletedAt: iso(u.deletedAt),
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
    lastLoginAt: iso(u.lastLoginAt),
  };
}

async function getPermissionKeys(userId: string, dbx: DbOrTx = db): Promise<PermissionKey[]> {
  const rows = await dbx
    .select({ key: userPermissions.permissionKey })
    .from(userPermissions)
    .where(eq(userPermissions.userId, userId));
  return rows.map((r) => r.key).filter(isPermissionKey);
}

export async function listUsers(query: UserListQuery): Promise<Paginated<UserSummary>> {
  const conditions: SQL[] = [isNull(users.deletedAt)];
  if (query.q) conditions.push(or(ilike(users.name, `%${query.q}%`), ilike(users.email, `%${query.q}%`))!);
  if (query.status) conditions.push(eq(users.status, query.status));
  if (query.role) conditions.push(eq(users.role, query.role));
  const where = and(...conditions);

  const sortCol =
    query.sort === "email" ? users.email : query.sort === "createdAt" ? users.createdAt : users.name;
  const dir = query.dir === "asc" ? asc : desc;

  const [rows, [total]] = await Promise.all([
    db
      .select()
      .from(users)
      .where(where)
      .orderBy(dir(sortCol))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ n: count() }).from(users).where(where),
  ]);
  return { items: rows.map(toUserSummary), page: query.page, pageSize: query.pageSize, total: total?.n ?? 0 };
}

export async function getUser(id: string): Promise<UserDetail> {
  const [[u], permissions] = await Promise.all([
    db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1),
    getPermissionKeys(id),
  ]);
  if (!u) throw notFound("User");
  return { ...toUserSummary(u), permissions };
}

async function assertEmailFree(email: string, exceptId?: string) {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)))
    .limit(1);
  if (existing && existing.id !== exceptId) {
    throw conflict("email_taken", "A user with this email already exists", "email");
  }
}

function assertGrantable(keys: string[]) {
  const bad = keys.filter((k) => !(ADMIN_GRANTABLE_PERMISSIONS as readonly string[]).includes(k));
  if (bad.length) throw badRequest("invalid_permission", `Cannot grant: ${bad.join(", ")}`, "permissions");
}

export async function createUser(actor: Actor, input: CreateUserInput, ip: string | null): Promise<UserDetail> {
  await assertEmailFree(input.email);
  if (input.role === "admin") assertGrantable(input.permissions);
  const passwordHash = await hash(input.password);

  return db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        status: "active",
        createdById: actor?.id ?? null,
      })
      .returning();
    if (!u) throw new Error("Insert returned no row");

    const permissions = input.role === "admin" ? [...new Set(input.permissions)] : [];
    if (permissions.length) {
      await tx.insert(userPermissions).values(
        permissions.map((permissionKey) => ({ userId: u.id, permissionKey, grantedById: actor?.id ?? null })),
      );
    }
    await writeAudit(tx, actor, {
      entity: "user",
      recordId: u.id,
      action: "create",
      after: { name: u.name, email: u.email, role: u.role, status: u.status, permissions },
      ip,
    });
    return { ...toUserSummary(u), permissions: permissions as PermissionKey[] };
  });
}

export async function updateUser(actor: Actor, id: string, input: UpdateUserInput, ip: string | null): Promise<UserDetail> {
  const [before] = await db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  if (!before) throw notFound("User");
  if (input.email) await assertEmailFree(input.email, id);

  const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) patch.name = input.name;
  if (input.email !== undefined) patch.email = input.email;
  if (input.password !== undefined) patch.passwordHash = await hash(input.password);
  const roleChanged = input.role !== undefined && input.role !== before.role;
  if (roleChanged) {
    if (actor && actor.id === id) throw badRequest("self_role", "You cannot change your own role", "role");
    if (before.role === "super_admin") await assertAnotherActiveSuperAdmin(id);
    patch.role = input.role;
  }

  return db.transaction(async (tx) => {
    const [after] = await tx.update(users).set(patch).where(eq(users.id, id)).returning();
    if (!after) throw notFound("User");
    // A Super Admin holds everything implicitly, so stored grants are dropped on promotion.
    if (roleChanged && after.role === "super_admin") await tx.delete(userPermissions).where(eq(userPermissions.userId, id));
    const changes = diff(
      { name: before.name, email: before.email, role: before.role, passwordChanged: false },
      { name: after.name, email: after.email, role: after.role, passwordChanged: input.password !== undefined },
    );
    await writeAudit(tx, actor, { entity: "user", recordId: id, action: "update", ...changes, ip });
    if (input.password !== undefined) await revokeUserSessions(id);
    return { ...toUserSummary(after), permissions: await getPermissionKeys(id, tx) };
  });
}

export async function setUserStatus(
  actor: Actor,
  id: string,
  input: SetUserStatusInput,
  ip: string | null,
): Promise<UserDetail> {
  const [before] = await db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  if (!before) throw notFound("User");
  if (actor && actor.id === id && input.status !== "active") {
    throw badRequest("self_status", "You cannot suspend or deactivate your own account");
  }
  if (before.role === "super_admin" && input.status !== "active") await assertAnotherActiveSuperAdmin(id);

  return db.transaction(async (tx) => {
    const [after] = await tx
      .update(users)
      .set({ status: input.status, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    if (!after) throw notFound("User");
    await writeAudit(tx, actor, {
      entity: "user",
      recordId: id,
      action: `status_${input.status}`,
      before: { status: before.status },
      after: { status: after.status },
      reason: input.reason ?? null,
      ip,
    });
    if (input.status !== "active") await revokeUserSessions(id);
    return { ...toUserSummary(after), permissions: await getPermissionKeys(id, tx) };
  });
}

/** Soft delete (PRD 4.3, 12): login is removed, the identity stays for history. */
export async function deleteUser(actor: Actor, id: string, reason: string | undefined, ip: string | null): Promise<void> {
  const [before] = await db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  if (!before) throw notFound("User");
  if (actor && actor.id === id) throw badRequest("self_delete", "You cannot delete your own account");
  if (before.role === "super_admin") await assertAnotherActiveSuperAdmin(id);

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ deletedAt: new Date(), status: "deactivated", updatedAt: new Date() })
      .where(eq(users.id, id));
    await tx.delete(userPermissions).where(eq(userPermissions.userId, id));
    await writeAudit(tx, actor, {
      entity: "user",
      recordId: id,
      action: "delete",
      before: { name: before.name, email: before.email, role: before.role, status: before.status },
      reason: reason ?? null,
      ip,
    });
  });
  await revokeUserSessions(id);
}

export async function setPermissions(
  actor: Actor,
  id: string,
  input: SetPermissionsInput,
  ip: string | null,
): Promise<UserDetail> {
  const [u] = await db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  if (!u) throw notFound("User");
  if (u.role !== "admin") throw badRequest("not_admin", "Permissions can only be set for Admin users");
  assertGrantable(input.permissions);
  const next = [...new Set(input.permissions)].sort();

  return db.transaction(async (tx) => {
    const before = (await getPermissionKeys(id, tx)).sort();
    await tx.delete(userPermissions).where(eq(userPermissions.userId, id));
    if (next.length) {
      await tx
        .insert(userPermissions)
        .values(next.map((permissionKey) => ({ userId: id, permissionKey, grantedById: actor?.id ?? null })));
    }
    await writeAudit(tx, actor, {
      entity: "permissions",
      recordId: id,
      action: "set",
      before: { permissions: before },
      after: { permissions: next },
      ip,
    });
    return { ...toUserSummary(u), permissions: next as PermissionKey[] };
  });
}

async function assertAnotherActiveSuperAdmin(exceptId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "super_admin"), eq(users.status, "active"), isNull(users.deletedAt)));
  const [self] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, exceptId))
    .limit(1);
  const others = (row?.n ?? 0) - (self?.status === "active" ? 1 : 0);
  if (others < 1) {
    throw badRequest("last_super_admin", "At least one active Super Admin must remain");
  }
}
