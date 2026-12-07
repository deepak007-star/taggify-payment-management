import { describe, expect, it } from "vitest";
import { asAdmin, createAgency, createPage, createPayment } from "./helpers.js";

/** A campaign can run on several of its agency's pages for one agreed amount. */
describe("campaigns on several pages", () => {
  async function setup() {
    const admin = await asAdmin();
    const agency = await createAgency(admin, "Acme Media");
    const p1 = await createPage(admin, agency.id, "@foodiesdaily");
    const p2 = await createPage(admin, agency.id, "@travelwithus");
    const p3 = await createPage(admin, agency.id, "@citybites");
    return { admin, agency, p1, p2, p3 };
  }

  it("creates a campaign with several pages and one agreed amount", async () => {
    const { admin, agency, p1, p2 } = await setup();
    const res = await admin
      .post("/api/campaigns")
      .send({ agencyId: agency.id, pageIds: [p1.id, p2.id, p1.id], campaignDate: "2026-11-12", agreedAmount: "30000" });
    expect(res.status).toBe(201);
    // Duplicates are dropped and the chosen order is kept; the first page is the main one.
    expect(res.body.pages.map((p: { id: string }) => p.id)).toEqual([p1.id, p2.id]);
    expect(res.body.pageId).toBe(p1.id);
    expect(res.body.pageName).toBe("@foodiesdaily, @travelwithus");
    expect(res.body.agreedAmount).toBe("30000.00");
    expect(res.body.outstandingAmount).toBe("30000.00");
  });

  it("still accepts a single pageId", async () => {
    const { admin, agency, p1 } = await setup();
    const res = await admin.post("/api/campaigns").send({ agencyId: agency.id, pageId: p1.id, campaignDate: "2026-11-12", agreedAmount: "1000" });
    expect(res.status).toBe(201);
    expect(res.body.pages).toHaveLength(1);
  });

  it("requires at least one page and rejects another agency's page", async () => {
    const { admin, agency, p1 } = await setup();
    const none = await admin.post("/api/campaigns").send({ agencyId: agency.id, pageIds: [], campaignDate: "2026-11-12", agreedAmount: "1000" });
    expect(none.status).toBe(400);
    expect(none.body.error.field).toBe("pageIds");

    const other = await createAgency(admin, "Bright Studios");
    const otherPage = await createPage(admin, other.id, "@brightpage");
    const mixed = await admin
      .post("/api/campaigns")
      .send({ agencyId: agency.id, pageIds: [p1.id, otherPage.id], campaignDate: "2026-11-12", agreedAmount: "1000" });
    expect(mixed.status).toBe(422);
    expect(mixed.body.error.code).toBe("page_agency_mismatch");
  });

  it("changes pages on edit, even after payments are allocated, without touching the money", async () => {
    const { admin, agency, p1, p2, p3 } = await setup();
    const created = await admin.post("/api/campaigns").send({ agencyId: agency.id, pageIds: [p1.id], campaignDate: "2026-11-12", agreedAmount: "20000" });
    const pay = await createPayment(admin, { agencyId: agency.id, amountReceived: "5000", allocations: [{ campaignId: created.body.id, amount: "5000" }] });
    expect(pay.status).toBe(201);

    const edited = await admin.patch(`/api/campaigns/${created.body.id}`).send({ pageIds: [p2.id, p3.id] });
    expect(edited.status).toBe(200);
    expect(edited.body.pages.map((p: { id: string }) => p.id)).toEqual([p2.id, p3.id]);
    expect(edited.body.pageId).toBe(p2.id);
    expect(edited.body.allocatedAmount).toBe("5000.00");
    expect(edited.body.outstandingAmount).toBe("15000.00");
  });

  it("lists the campaign under every one of its pages", async () => {
    const { admin, agency, p1, p2, p3 } = await setup();
    await admin.post("/api/campaigns").send({ agencyId: agency.id, pageIds: [p1.id, p2.id], campaignDate: "2026-11-12", agreedAmount: "10000" });
    expect((await admin.get(`/api/campaigns?pageId=${p1.id}`)).body.total).toBe(1);
    expect((await admin.get(`/api/campaigns?pageId=${p2.id}`)).body.total).toBe(1);
    expect((await admin.get(`/api/campaigns?pageId=${p3.id}`)).body.total).toBe(0);
    // Search matches any of its pages, not only the first.
    expect((await admin.get("/api/campaigns?q=travelwithus")).body.total).toBe(1);
  });

  it("splits page-wise figures evenly so page totals add up to the campaign total", async () => {
    const { admin, agency, p1, p2, p3 } = await setup();
    const shared = await admin.post("/api/campaigns").send({ agencyId: agency.id, pageIds: [p1.id, p2.id], campaignDate: "2026-11-12", agreedAmount: "30000" });
    await admin.post("/api/campaigns").send({ agencyId: agency.id, pageIds: [p3.id], campaignDate: "2026-11-12", agreedAmount: "10000" });
    await createPayment(admin, { agencyId: agency.id, amountReceived: "10000", allocations: [{ campaignId: shared.body.id, amount: "10000" }] });

    // Page screen: an equal share of the shared campaign.
    const page1 = await admin.get(`/api/pages/${p1.id}`);
    expect(page1.body.totals.campaignCount).toBe(1);
    expect(page1.body.totals.sharedCampaignCount).toBe(1);
    expect(page1.body.totals.totalCampaignValue).toBe("15000.00");
    expect(page1.body.totals.totalOutstanding).toBe("10000.00");

    // Page-wise report: shares per page, and the total matches the campaigns' total.
    const report = await admin.get("/api/reports/page");
    expect(report.status).toBe(200);
    const byCode = Object.fromEntries(report.body.rows.map((r: { code: string; value: string }) => [r.code, r.value]));
    expect(byCode[p1.code]).toBe("15000.00");
    expect(byCode[p2.code]).toBe("15000.00");
    expect(byCode[p3.code]).toBe("10000.00");
    expect(report.body.totals.value).toBe("40000.00");
    expect(report.body.totals.outstanding).toBe("30000.00");

    // Dashboard: overall totals are unchanged by sharing; the page chart splits the same way.
    const dash = await admin.get("/api/summary/dashboard?preset=all");
    expect(dash.body.totals.totalCampaignValue).toBe("40000.00");
    const chart = Object.fromEntries(dash.body.pageBreakdown.map((r: { pageId: string; totalCampaignValue: string }) => [r.pageId, r.totalCampaignValue]));
    expect(chart[p1.id]).toBe("15000.00");
    expect(chart[p2.id]).toBe("15000.00");

    // Dashboard filtered to one page: the shared campaign counts in full.
    const filtered = await admin.get(`/api/summary/dashboard?preset=all&pageId=${p2.id}`);
    expect(filtered.body.totals.totalCampaignValue).toBe("30000.00");
    expect(filtered.body.totals.campaignCount).toBe(1);
  });

  it("locks a page's agency once any campaign uses it, not only as its first page", async () => {
    const { admin, agency, p1, p2 } = await setup();
    await admin.post("/api/campaigns").send({ agencyId: agency.id, pageIds: [p1.id, p2.id], campaignDate: "2026-11-12", agreedAmount: "1000" });
    const other = await createAgency(admin, "Bright Studios");
    const move = await admin.patch(`/api/pages/${p2.id}`).send({ agencyId: other.id });
    expect(move.status).toBe(422);
    expect(move.body.error.code).toBe("agency_locked");
  });
});
