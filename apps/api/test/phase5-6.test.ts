import { describe, expect, it } from "vitest";
import type { Response } from "supertest";

/** Collect a binary response body into a Buffer (supertest only parses known text types). */
const binary = (res: Response, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on("data", (c: Buffer) => chunks.push(c));
  res.on("end", () => cb(null, Buffer.concat(chunks)));
};
import { asAdmin, asSuper, createAgency, createCampaign, createPage, createPayment, seedAdmin, signIn, ADMIN } from "./helpers.js";

async function seedBusiness(admin: Awaited<ReturnType<typeof asAdmin>>) {
  const acme = await createAgency(admin, "Acme Media");
  const bright = await createAgency(admin, "Bright Studios");
  const page = await createPage(admin, acme.id, "@foodiesdaily");
  const brightPage = await createPage(admin, bright.id, "@brightpage");
  const c1 = await createCampaign(admin, { agencyId: acme.id, pageId: page.id, agreedAmount: "50000", campaignDate: "2026-11-10", dueDate: "2026-11-30" });
  const c2 = await createCampaign(admin, { agencyId: acme.id, pageId: page.id, agreedAmount: "20000", campaignDate: "2026-12-02" });
  const c3 = await createCampaign(admin, { agencyId: bright.id, pageId: brightPage.id, agreedAmount: "10000", campaignDate: "2026-12-03" });
  const pay = await createPayment(admin, { agencyId: acme.id, amountReceived: "60000", paymentDate: "2026-12-01", utr: "UTR-1", allocations: [{ campaignId: c1.id, amount: "50000" }] });
  expect(pay.status).toBe(201);
  return { acme, bright, page, c1, c2, c3, pay: pay.body as { id: string; code: string } };
}

describe("dashboard with filters", () => {
  it("scopes campaign figures by campaign date and payment figures by payment date", async () => {
    const admin = await asAdmin();
    await seedBusiness(admin);

    const all = await admin.get("/api/summary/dashboard?preset=all");
    expect(all.status).toBe(200);
    expect(all.body.totals.totalCampaignValue).toBe("80000.00");
    expect(all.body.totals.totalOutstanding).toBe("30000.00");
    expect(all.body.totals.totalUnallocated).toBe("10000.00");
    expect(all.body.totals.totalAllocated).toBe("50000.00");
    expect(all.body.agencyOutstanding[0].agencyName).toBe("Acme Media");
    expect(all.body.agencyOutstanding[0].totalOutstanding).toBe("20000.00");

    // November only: one campaign (fully paid), no payments
    const nov = await admin.get("/api/summary/dashboard?preset=custom&dateFrom=2026-11-01&dateTo=2026-11-30");
    expect(nov.body.totals.campaignCount).toBe(1);
    expect(nov.body.totals.totalCampaignValue).toBe("50000.00");
    expect(nov.body.totals.totalOutstanding).toBe("0.00");
    expect(nov.body.totals.totalAllocated).toBe("0.00");
    expect(nov.body.range.label).toContain("01-11-2026");

    // Trend: 12 months ending at the range end; Nov booked 50k, Dec booked 30k (c2+c3) and received 60k.
    expect(all.body.monthlyTrend).toHaveLength(12);
    const byMonth = Object.fromEntries(all.body.monthlyTrend.map((m: { month: string; booked: string; received: string }) => [m.month, m]));
    expect(byMonth["2026-11"].booked).toBe("50000.00");
    expect(byMonth["2026-11"].received).toBe("0.00");
    expect(byMonth["2026-12"].booked).toBe("30000.00");
    expect(byMonth["2026-12"].received).toBe("60000.00");
    // Page breakdown: Acme's page carries 70k (20k outstanding), Bright's 10k (all outstanding).
    expect(all.body.pageBreakdown).toHaveLength(2);
    expect(all.body.pageBreakdown[0].totalCampaignValue).toBe("70000.00");
    expect(all.body.pageBreakdown[0].totalOutstanding).toBe("20000.00");
    expect(all.body.pageBreakdown[1].totalCampaignValue).toBe("10000.00");

    // Filter by agency
    const bright = await admin.get(`/api/summary/dashboard?preset=all&agencyId=${all.body.topAgenciesByValue.find((a: { agencyName: string }) => a.agencyName === "Bright Studios").agencyId}`);
    expect(bright.body.totals.totalCampaignValue).toBe("10000.00");
    expect(bright.body.totals.unpaidCount).toBe(1);
  });
});

describe("reports and exports", () => {
  it("builds every report type with totals and respects filters", async () => {
    const admin = await asAdmin();
    const s = await seedBusiness(admin);
    for (const type of ["agency", "campaign", "payment", "outstanding", "unallocated", "date", "page"]) {
      const res = await admin.get(`/api/reports/${type}`);
      expect(res.status, type).toBe(200);
      expect(res.body.currency).toBe("INR");
      expect(res.body.columns.length).toBeGreaterThan(2);
    }
    const outstanding = await admin.get("/api/reports/outstanding");
    expect(outstanding.body.rows).toHaveLength(2);
    expect(outstanding.body.totals.outstanding).toBe("30000.00");

    const agency = await admin.get(`/api/reports/agency?agencyId=${s.acme.id}`);
    expect(agency.body.rows).toHaveLength(1);
    expect(agency.body.rows[0].unallocated).toBe("10000.00");
    expect(agency.body.filters.some((f: { label: string }) => f.label === "Agency")).toBe(true);

    const campaignRows = await admin.get("/api/reports/campaign?paymentStatus=paid");
    expect(campaignRows.body.rows).toHaveLength(1);
    expect(campaignRows.body.rows[0].status).toBe("Paid");

    const unalloc = await admin.get("/api/reports/unallocated");
    expect(unalloc.body.rows[0].unallocated).toBe("10000.00");

    const byDate = await admin.get("/api/reports/date?dateFrom=2026-12-01&dateTo=2026-12-31");
    expect(byDate.body.rows.map((r: { day: string }) => r.day)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });

  it("exports Excel, PDF and CSV with the right content types, and needs report.export", async () => {
    const admin = await asAdmin();
    await seedBusiness(admin);
    const csv = await admin.get("/api/reports/outstanding/export?format=csv");
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.headers["content-disposition"]).toContain("Outstanding_Report");
    expect(csv.text).toContain("Date basis,Campaign date");
    expect(csv.text).toContain("Total,");

    const xlsx = await admin.get("/api/reports/campaign/export?format=xlsx").buffer(true).parse(binary);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers["content-type"]).toContain("spreadsheetml");
    expect(Buffer.from(xlsx.body).subarray(0, 2).toString()).toBe("PK");

    const pdf = await admin.get("/api/reports/payment/export?format=pdf").buffer(true).parse(binary);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(Buffer.from(pdf.body).subarray(0, 4).toString()).toBe("%PDF");

    const viewer = await (async () => { await seedAdminWithEmail(); return signIn({ email: "viewer@test.local", password: "viewer-password-1" }); })();
    expect((await viewer.get("/api/reports/outstanding")).status).toBe(200);
    expect((await viewer.get("/api/reports/outstanding/export?format=csv")).status).toBe(403);
  });
});

async function seedAdminWithEmail() {
  const { hash } = await import("@node-rs/argon2");
  const { db } = await import("../src/db/client.js");
  const { userPermissions, users } = await import("../src/db/schema.js");
  const [u] = await db.insert(users).values({ name: "Viewer", email: "viewer@test.local", passwordHash: await hash("viewer-password-1"), role: "admin" }).returning();
  await db.insert(userPermissions).values([{ userId: u!.id, permissionKey: "report.view" }, { userId: u!.id, permissionKey: "campaign.view" }]);
}

describe("audit log", () => {
  it("lists entries for Super Admin with filters, and is closed to Admin", async () => {
    const superAgent = await asSuper();
    await seedAdmin();
    const admin = await signIn(ADMIN);
    const agency = await createAgency(admin, "Audit Co");

    expect((await admin.get("/api/audit")).status).toBe(403);
    const all = await superAgent.get("/api/audit?pageSize=50");
    expect(all.status).toBe(200);
    expect(all.body.items.some((e: { entity: string; action: string }) => e.entity === "agency" && e.action === "create")).toBe(true);
    const filtered = await superAgent.get(`/api/audit?entity=agency&recordId=${agency.code}`);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0].actorName).toBe("Test Admin");
  });
});

describe("attachments", () => {
  it("uploads, lists, serves and soft-deletes a payment proof with permission checks", async () => {
    const admin = await asAdmin();
    const agency = await createAgency(admin);
    const pay = await createPayment(admin, { agencyId: agency.id, amountReceived: "1000" });
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

    const up = await admin.post(`/api/payments/${pay.body.id}/attachments`).attach("file", png, { filename: "proof.png", contentType: "image/png" });
    expect(up.status).toBe(201);
    expect(up.body.fileName).toBe("proof.png");
    expect(up.body.sizeBytes).toBe(png.length);

    const bad = await admin.post(`/api/payments/${pay.body.id}/attachments`).attach("file", Buffer.from("hello"), { filename: "x.exe", contentType: "application/octet-stream" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("unsupported_file");

    const list = await admin.get(`/api/payments/${pay.body.id}/attachments`);
    expect(list.body).toHaveLength(1);

    const file = await admin.get(`/api/attachments/${up.body.id}/file`).buffer(true).parse(binary);
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toBe("image/png");
    expect(Buffer.from(file.body).equals(png)).toBe(true);

    expect((await admin.delete(`/api/attachments/${up.body.id}`)).status).toBe(204);
    expect((await admin.get(`/api/payments/${pay.body.id}/attachments`)).body).toHaveLength(0);
    expect((await admin.get(`/api/attachments/${up.body.id}/file`)).status).toBe(404);
  });

  it("Admin without attachment.view cannot fetch files", async () => {
    const admin = await asAdmin(["agency.view", "agency.create", "payment.view", "payment.create"]);
    const agency = await createAgency(admin);
    const pay = await createPayment(admin, { agencyId: agency.id, amountReceived: "1000" });
    expect((await admin.get(`/api/payments/${pay.body.id}/attachments`)).status).toBe(403);
    expect((await admin.post(`/api/payments/${pay.body.id}/attachments`).attach("file", Buffer.from("x"), { filename: "a.png", contentType: "image/png" })).status).toBe(403);
  });
});

describe("agency merge", () => {
  it("moves campaigns and payments to the target, retires the source and keeps history", async () => {
    const admin = await asAdmin();
    const s = await seedBusiness(admin);
    const dup = await admin.post("/api/agencies").send({ name: "ACME Media Pvt Ltd", confirmDuplicate: true });
    expect(dup.status).toBe(201);
    const dupPage = await createPage(admin, dup.body.id, "@duppage");
    const dupCampaign = await createCampaign(admin, { agencyId: dup.body.id, pageId: dupPage.id, agreedAmount: "5000" });

    expect((await admin.post(`/api/agencies/${dup.body.id}/merge`).send({ targetAgencyId: dup.body.id, reason: "x" })).status).toBe(422);
    const merged = await admin.post(`/api/agencies/${dup.body.id}/merge`).send({ targetAgencyId: s.acme.id, reason: "Same client entered twice" });
    expect(merged.status).toBe(200);
    expect(merged.body.status).toBe("inactive");
    expect(merged.body.mergedIntoId).toBe(s.acme.id);

    const moved = await admin.get(`/api/campaigns/${dupCampaign.id}`);
    expect(moved.body.agencyId).toBe(s.acme.id);
    expect(moved.body.code).toBe(dupCampaign.code);
    // The duplicate's pages move with it, so the campaign's page still belongs to its agency.
    expect((await admin.get(`/api/pages/${dupPage.id}`)).body.agencyId).toBe(s.acme.id);
    const acme = await admin.get(`/api/agencies/${s.acme.id}`);
    expect(acme.body.totals.campaignCount).toBe(3);

    expect((await admin.post(`/api/agencies/${dup.body.id}/merge`).send({ targetAgencyId: s.acme.id, reason: "again" })).status).toBe(422);
    // Payments cannot go to a retired agency
    const res = await createPayment(admin, { agencyId: dup.body.id, amountReceived: "100" });
    expect(res.status).toBe(422);
  });
});
