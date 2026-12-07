import { hash } from "@node-rs/argon2";
import request from "supertest";
import type TestAgent from "supertest/lib/agent.js";
import { ADMIN_GRANTABLE_PERMISSIONS, type PermissionKey } from "@taggify/shared";
import { createApp } from "../src/app.js";
import { db } from "../src/db/client.js";
import { userPermissions, users } from "../src/db/schema.js";

export const app = createApp();

export const SUPER = { email: "super@test.local", password: "super-password-1" };
export const ADMIN = { email: "admin@test.local", password: "admin-password-1" };

export async function seedSuperAdmin() {
  const [u] = await db
    .insert(users)
    .values({ name: "Test Super", email: SUPER.email, passwordHash: await hash(SUPER.password), role: "super_admin" })
    .returning();
  return u!;
}

export async function seedAdmin(permissions: readonly PermissionKey[] = ADMIN_GRANTABLE_PERMISSIONS) {
  const [u] = await db
    .insert(users)
    .values({ name: "Test Admin", email: ADMIN.email, passwordHash: await hash(ADMIN.password), role: "admin" })
    .returning();
  if (permissions.length) {
    await db.insert(userPermissions).values(permissions.map((permissionKey) => ({ userId: u!.id, permissionKey })));
  }
  return u!;
}

/** A supertest agent that keeps the session cookie between calls. */
export async function signIn(creds: { email: string; password: string }): Promise<TestAgent> {
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send(creds);
  if (res.status !== 200) throw new Error(`Login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export async function asSuper() {
  await seedSuperAdmin();
  return signIn(SUPER);
}

export async function asAdmin(permissions?: readonly PermissionKey[]) {
  await seedAdmin(permissions);
  return signIn(ADMIN);
}

export async function createAgency(agent: TestAgent, name = "Acme Media") {
  const res = await agent.post("/api/agencies").send({ name });
  expect201(res, "agency");
  return res.body as { id: string; code: string; name: string };
}

export async function createPage(agent: TestAgent, agencyId: string, name = "@foodiesdaily") {
  const res = await agent.post("/api/pages").send({ agencyId, name, platform: "instagram" });
  expect201(res, "page");
  return res.body as { id: string; code: string; name: string; agencyId: string };
}

export async function createCampaign(
  agent: TestAgent,
  input: { agencyId: string; pageId: string; agreedAmount: string; campaignDate?: string; dueDate?: string; name?: string },
) {
  const res = await agent.post("/api/campaigns").send({ campaignDate: "2026-11-12", ...input });
  expect201(res, "campaign");
  return res.body as { id: string; code: string; outstandingAmount: string; paymentStatus: string; isOverdue: boolean };
}

export async function createPayment(
  agent: TestAgent,
  input: { agencyId: string; amountReceived: string; paymentDate?: string; utr?: string; utrOverrideReason?: string; allocations?: { campaignId: string; amount: string }[] },
) {
  const res = await agent.post("/api/payments").send({ paymentDate: "2026-11-20", ...input });
  return res;
}

function expect201(res: request.Response, what: string) {
  if (res.status !== 201) throw new Error(`Creating ${what} failed: ${res.status} ${JSON.stringify(res.body)}`);
}
