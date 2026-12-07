import { describe, expect, it } from "vitest";
import { asAdmin, createAgency, createCampaign, createPage, createPayment } from "./helpers.js";

describe("agencies, pages and campaigns", () => {
  it("assigns sequential human IDs", async () => {
    const admin = await asAdmin();
    const a1 = await createAgency(admin, "Acme Media");
    const a2 = await createAgency(admin, "Bright Studios");
    expect(a1.code).toBe("AGY-0001");
    expect(a2.code).toBe("AGY-0002");
    const p = await createPage(admin, a1.id);
    expect(p.code).toBe("PG-0001");
    const c = await createCampaign(admin, { agencyId: a1.id, pageId: p.id, agreedAmount: "50000" });
    expect(c.code).toBe("CMP-0001");
  });

  it("warns on a similarly named agency and allows a confirmed save", async () => {
    const admin = await asAdmin();
    await createAgency(admin, "Acme Media Pvt Ltd");
    const dup = await admin.post("/api/agencies").send({ name: "ACME media" });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("duplicate_agency");
    expect(dup.body.error.details.existing.code).toBe("AGY-0001");

    const confirmed = await admin.post("/api/agencies").send({ name: "ACME media", confirmDuplicate: true });
    expect(confirmed.status).toBe(201);
  });

  it("does not allow an inactive agency on a new campaign", async () => {
    const admin = await asAdmin();
    const a = await createAgency(admin);
    const p = await createPage(admin, a.id);
    expect((await admin.patch(`/api/agencies/${a.id}`).send({ status: "inactive" })).status).toBe(200);
    const res = await admin.post("/api/campaigns").send({ agencyId: a.id, pageId: p.id, campaignDate: "2026-11-12", agreedAmount: "1000" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("agency_inactive");
  });

  it("derives status and overdue correctly, including the no-due-date case", async () => {
    const admin = await asAdmin();
    const a = await createAgency(admin);
    const p = await createPage(admin, a.id);
    const noDue = await createCampaign(admin, { agencyId: a.id, pageId: p.id, agreedAmount: "10000", campaignDate: "2020-01-01" });
    const pastDue = await createCampaign(admin, { agencyId: a.id, pageId: p.id, agreedAmount: "10000", campaignDate: "2020-01-01", dueDate: "2020-02-01" });
    const futureDue = await createCampaign(admin, { agencyId: a.id, pageId: p.id, agreedAmount: "10000", campaignDate: "2026-01-01", dueDate: "2099-01-01" });

    expect(noDue.paymentStatus).toBe("unpaid");
    expect(noDue.isOverdue).toBe(false);
    expect(pastDue.isOverdue).toBe(true);
    expect(futureDue.isOverdue).toBe(false);

    // Pay the overdue one in full: status Paid, overdue flag clears.
    const pay = await createPayment(admin, { agencyId: a.id, amountReceived: "10000", allocations: [{ campaignId: pastDue.id, amount: "10000" }] });
    expect(pay.status).toBe(201);
    const detail = await admin.get(`/api/campaigns/${pastDue.id}`);
    expect(detail.body.paymentStatus).toBe("paid");
    expect(detail.body.isOverdue).toBe(false);
    expect(detail.body.outstandingAmount).toBe("0.00");
  });

  it("filters and groups the register by agency with totals", async () => {
    const admin = await asAdmin();
    const a1 = await createAgency(admin, "Acme");
    const a2 = await createAgency(admin, "Bright");
    const p = await createPage(admin, a1.id);
    const p2 = await createPage(admin, a2.id, "@brightpage");
    await createCampaign(admin, { agencyId: a1.id, pageId: p.id, agreedAmount: "10000" });
    await createCampaign(admin, { agencyId: a1.id, pageId: p.id, agreedAmount: "20000" });
    await createCampaign(admin, { agencyId: a2.id, pageId: p2.id, agreedAmount: "5000" });

    const filtered = await admin.get(`/api/campaigns?agencyId=${a1.id}`);
    expect(filtered.body.total).toBe(2);

    const grouped = await admin.get("/api/campaigns?groupByAgency=true");
    expect(grouped.status).toBe(200);
    const acme = grouped.body.groups.find((g: { agencyName: string }) => g.agencyName === "Acme");
    expect(acme.campaignCount).toBe(2);
    expect(acme.totalCampaignValue).toBe("30000.00");
    expect(acme.totalOutstanding).toBe("30000.00");

    const agencyDetail = await admin.get(`/api/agencies/${a1.id}`);
    expect(agencyDetail.body.totals.campaignCount).toBe(2);
    expect(agencyDetail.body.totals.unpaidCount).toBe(2);
  });

  it("cancelling a campaign needs a reason and keeps the record", async () => {
    const admin = await asAdmin();
    const a = await createAgency(admin);
    const p = await createPage(admin, a.id);
    const c = await createCampaign(admin, { agencyId: a.id, pageId: p.id, agreedAmount: "10000" });
    expect((await admin.post(`/api/campaigns/${c.id}/cancel`).send({})).status).toBe(400);
    const res = await admin.post(`/api/campaigns/${c.id}/cancel`).send({ reason: "Booked by mistake" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
    const detail = await admin.get(`/api/campaigns/${c.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.cancelReason).toBe("Booked by mistake");
  });

  it("a page belongs to one agency: campaigns can only use their own agency's pages", async () => {
    const admin = await asAdmin();
    const acme = await createAgency(admin, "Acme");
    const bright = await createAgency(admin, "Bright");
    const acmePage = await createPage(admin, acme.id, "@acmepage");
    expect(acmePage.agencyId).toBe(acme.id);

    // A page needs an agency.
    expect((await admin.post("/api/pages").send({ name: "@orphan" })).status).toBe(400);

    // Bright cannot book a campaign on Acme's page.
    const wrong = await admin.post("/api/campaigns").send({ agencyId: bright.id, pageId: acmePage.id, campaignDate: "2026-11-12", agreedAmount: "1000" });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe("page_agency_mismatch");
    expect(wrong.body.error.field).toBe("pageId");

    // The picker only offers the agency's own pages.
    const brightPage = await createPage(admin, bright.id, "@brightpage");
    const options = await admin.get(`/api/pages/options?agencyId=${bright.id}`);
    expect(options.body.map((o: { id: string }) => o.id)).toEqual([brightPage.id]);
    const listed = await admin.get(`/api/pages?agencyId=${acme.id}`);
    expect(listed.body.total).toBe(1);
    expect(listed.body.items[0].agencyName).toBe("Acme");

    // A page with campaigns cannot move to another agency; one without can.
    await createCampaign(admin, { agencyId: acme.id, pageId: acmePage.id, agreedAmount: "1000" });
    const locked = await admin.patch(`/api/pages/${acmePage.id}`).send({ agencyId: bright.id });
    expect(locked.status).toBe(422);
    expect(locked.body.error.code).toBe("agency_locked");
    const moved = await admin.patch(`/api/pages/${brightPage.id}`).send({ agencyId: acme.id });
    expect(moved.status).toBe(200);
    expect(moved.body.agencyId).toBe(acme.id);

    // Changing a campaign's agency without changing its page is refused.
    const c = await createCampaign(admin, { agencyId: acme.id, pageId: acmePage.id, agreedAmount: "500" });
    const swap = await admin.patch(`/api/campaigns/${c.id}`).send({ agencyId: bright.id });
    expect(swap.status).toBe(422);
    expect(swap.body.error.code).toBe("page_agency_mismatch");
  });

  it("adds several pages at once, with a new agency or to an existing one", async () => {
    const admin = await asAdmin();

    // With a new agency: the agency and its pages are saved together.
    const created = await admin.post("/api/agencies").send({ name: "Acme", pages: [{ name: "@one", platform: "instagram" }, { name: "@two" }] });
    expect(created.status).toBe(201);
    const first = await admin.get(`/api/pages?agencyId=${created.body.id}`);
    expect(first.body.items.map((p: { name: string }) => p.name)).toEqual(["@one", "@two"]);

    // To an existing agency.
    const batch = await admin.post("/api/pages/batch").send({ agencyId: created.body.id, pages: [{ name: "@three" }, { name: "@four", platform: "youtube" }] });
    expect(batch.status).toBe(201);
    expect(batch.body).toHaveLength(2);
    expect(batch.body[0].code).not.toBe(batch.body[1].code);
    expect((await admin.get(`/api/pages?agencyId=${created.body.id}`)).body.total).toBe(4);

    // All or nothing: one bad row saves none, and a bad page stops the agency too.
    const bad = await admin.post("/api/pages/batch").send({ agencyId: created.body.id, pages: [{ name: "@five" }, { name: "" }] });
    expect(bad.status).toBe(400);
    expect((await admin.post("/api/pages/batch").send({ agencyId: created.body.id, pages: [] })).status).toBe(400);
    expect((await admin.get(`/api/pages?agencyId=${created.body.id}`)).body.total).toBe(4);
    expect((await admin.post("/api/agencies").send({ name: "Bright", pages: [{ name: "" }] })).status).toBe(400);
    expect((await admin.get("/api/agencies")).body.total).toBe(1);
  });

  it("creating an agency with pages needs page.create", async () => {
    const admin = await asAdmin(["agency.view", "agency.create"]);
    const res = await admin.post("/api/agencies").send({ name: "Acme", pages: [{ name: "@one" }] });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toContain("page.create");
    expect((await admin.post("/api/agencies").send({ name: "Acme" })).status).toBe(201);
  });
});
