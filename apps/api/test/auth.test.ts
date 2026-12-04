import { describe, expect, it } from "vitest";
import request from "supertest";
import { ADMIN, SUPER, app, asSuper, seedAdmin, seedSuperAdmin, signIn } from "./helpers.js";

describe("authentication", () => {
  it("signs in with correct credentials and returns effective permissions", async () => {
    await seedSuperAdmin();
    const res = await request(app).post("/api/auth/login").send(SUPER);
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("super_admin");
    expect(res.body.permissions).toContain("permissions.manage");
    expect(res.headers["set-cookie"]?.[0]).toMatch(/taggify_session=.*HttpOnly/);
  });

  it("rejects a wrong password without revealing which part was wrong", async () => {
    await seedSuperAdmin();
    const res = await request(app).post("/api/auth/login").send({ ...SUPER, password: "nope-nope-nope" });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("invalid_credentials");
  });

  it("requires a session for protected routes", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("blocks a suspended user from signing in and revokes their existing session", async () => {
    const superAgent = await asSuper();
    const admin = await seedAdmin();
    const adminAgent = await signIn(ADMIN);
    expect((await adminAgent.get("/api/auth/me")).status).toBe(200);

    const sus = await superAgent.post(`/api/users/${admin.id}/status`).send({ status: "suspended", reason: "test" });
    expect(sus.status).toBe(200);

    expect((await adminAgent.get("/api/auth/me")).status).toBe(401);
    const login = await request(app).post("/api/auth/login").send(ADMIN);
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe("account_suspended");
  });

  it("signs out", async () => {
    const agent = await asSuper();
    expect((await agent.post("/api/auth/logout")).status).toBe(204);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
});
