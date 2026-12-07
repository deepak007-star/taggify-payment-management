import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../src/db/client.js";
import { auditLogs, users } from "../src/db/schema.js";
import { ADMIN, asAdmin, asSuper, createAgency, seedAdmin, signIn } from "./helpers.js";

describe("roles and permissions", () => {
  it("Admin cannot reach user management or permission routes", async () => {
    const admin = await asAdmin();
    expect((await admin.get("/api/users")).status).toBe(403);
    expect((await admin.post("/api/users").send({})).status).toBe(403);
    expect((await admin.put("/api/users/00000000-0000-0000-0000-000000000000/permissions").send({ permissions: [] })).status).toBe(403);
  });

  it("Admin without agency.create cannot create an agency, even with agency.view", async () => {
    const admin = await asAdmin(["agency.view"]);
    expect((await admin.get("/api/agencies")).status).toBe(200);
    const res = await admin.post("/api/agencies").send({ name: "Acme" });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toContain("agency.create");
  });

  it("revoking a permission takes effect on the next request", async () => {
    const superAgent = await asSuper();
    const adminUser = await seedAdmin(["agency.view", "agency.create"]);
    const admin = await signIn(ADMIN);
    await createAgency(admin, "First");

    const put = await superAgent.put(`/api/users/${adminUser.id}/permissions`).send({ permissions: ["agency.view"] });
    expect(put.status).toBe(200);
    expect(put.body.permissions).toEqual(["agency.view"]);

    expect((await admin.post("/api/agencies").send({ name: "Second" })).status).toBe(403);
  });

  it("Super Admin cannot grant user-management keys to an Admin", async () => {
    const superAgent = await asSuper();
    const adminUser = await seedAdmin([]);
    const res = await superAgent.put(`/api/users/${adminUser.id}/permissions`).send({ permissions: ["user.create"] });
    expect(res.status).toBe(400);
  });

  it("deleting a user keeps their audit history and releases the login", async () => {
    const superAgent = await asSuper();
    const adminUser = await seedAdmin();
    const admin = await signIn(ADMIN);
    const agency = await createAgency(admin);

    const del = await superAgent.delete(`/api/users/${adminUser.id}`).send({ reason: "left company" });
    expect(del.status).toBe(204);

    const [row] = await db.select().from(users).where(eq(users.id, adminUser.id));
    expect(row?.deletedAt).not.toBeNull();
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.actorId, adminUser.id));
    expect(logs.some((l) => l.entity === "agency" && l.recordId === agency.id)).toBe(true);
    expect((await admin.get("/api/auth/me")).status).toBe(401);
  });

  it("the last active Super Admin cannot be deactivated", async () => {
    const superAgent = await asSuper();
    const me = (await superAgent.get("/api/auth/me")).body.user;
    const res = await superAgent.post(`/api/users/${me.id}/status`).send({ status: "deactivated" });
    expect(res.status).toBe(400);
  });

  it("Super Admin can reset a password and change a role, with guards", async () => {
    const superAgent = await asSuper();
    const adminUser = await seedAdmin(["agency.view"]);
    const admin = await signIn(ADMIN);

    // Reset password: old sessions end, old password stops working, new one works.
    const reset = await superAgent.patch(`/api/users/${adminUser.id}`).send({ password: "brand-new-pass-1" });
    expect(reset.status).toBe(200);
    expect((await admin.get("/api/auth/me")).status).toBe(401);
    await expect(signIn(ADMIN)).rejects.toThrow();
    const again = await signIn({ email: ADMIN.email, password: "brand-new-pass-1" });

    // Promote: becomes Super Admin, stored grants dropped, user routes open.
    const promote = await superAgent.patch(`/api/users/${adminUser.id}`).send({ role: "super_admin" });
    expect(promote.status).toBe(200);
    expect(promote.body.role).toBe("super_admin");
    expect(promote.body.permissions).toEqual([]);
    expect((await again.get("/api/users")).status).toBe(200);

    // Demote back: loses user routes at once.
    expect((await superAgent.patch(`/api/users/${adminUser.id}`).send({ role: "admin" })).status).toBe(200);
    expect((await again.get("/api/users")).status).toBe(403);

    // Nobody changes their own role.
    const me = (await superAgent.get("/api/auth/me")).body.user;
    const self = await superAgent.patch(`/api/users/${me.id}`).send({ role: "admin" });
    expect(self.status).toBe(400);
    expect(self.body.error.code).toBe("self_role");
  });
});
