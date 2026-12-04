import { describe, expect, it } from "vitest";
import { asAdmin, createAgency, createCampaign, createPage, createPayment } from "./helpers.js";

describe("agencies, pages and campaigns", () => {
  it("assigns sequential human IDs", async () => {
    const admin = await asAdmin();
    const a1 = await createAgency(admin, "Acme Media");
    const a2 = await createAgency(admin, "Bright Studios");
    expect(a1.code).toBe("AGY-0001");
    expect(a2.code).toBe("AGY-0002");
    const p = await createPage(admin);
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
    const p = await createPage(admin);
    expect((await admin.patch(`/api/agencies/${a.id}`).send({ status: "inactive" })).status).toBe(200);
    const res = await admin.post("/api/campaigns").send({ agencyId: a.id, pageId: p.id, campaignDate: "2026-11-12", agreedAmount: "1000" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("agency_inactive");
  });

  it("derives status and overdue correctly, including the no-due-date case", async () => {
    const admin = await asAdmin();
    const a = await createAgency(admin);
    const p = await createPage(admin);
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
    const p = await createPage(admin);
    await createCampaign(admin, { agencyId: a1.id, pageId: p.id, agreedAmount: "10000" });
    await createCampaign(admin, { agencyId: a1.id, pageId: p.id, agreedAmount: "20000" });
    await createCampaign(admin, { agencyId: a2.id, pageId: p.id, agreedAmount: "5000" });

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
    const p = await createPage(admin);
    const c = await createCampaign(admin, { agencyId: a.id, pageId: p.id, agreedAmount: "10000" });
    expect((await admin.post(`/api/campaigns/${c.id}/cancel`).send({})).status).toBe(400);
    const res = await admin.post(`/api/campaigns/${c.id}/cancel`).send({ reason: "Booked by mistake" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
    const detail = await admin.get(`/api/campaigns/${c.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.cancelReason).toBe("Booked by mistake");
  });
});
