import { describe, expect, it } from "vitest";
import { asAdmin, createAgency, createCampaign, createPage, createPayment } from "./helpers.js";

async function setup() {
  const admin = await asAdmin();
  const agency = await createAgency(admin, "Acme Media");
  const page = await createPage(admin, agency.id);
  return { admin, agency, page };
}

describe("payments and allocations", () => {
  it("PRD 9.1 example: ₹50,000 campaign with ₹20,000 + ₹10,000 allocated leaves ₹20,000 outstanding", async () => {
    const { admin, agency, page } = await setup();
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "50000" });
    const p1 = await createPayment(admin, { agencyId: agency.id, amountReceived: "20000", allocations: [{ campaignId: c.id, amount: "20000" }] });
    const p2 = await createPayment(admin, { agencyId: agency.id, amountReceived: "10000", allocations: [{ campaignId: c.id, amount: "10000" }] });
    expect(p1.status).toBe(201);
    expect(p2.status).toBe(201);
    const detail = await admin.get(`/api/campaigns/${c.id}`);
    expect(detail.body.allocatedAmount).toBe("30000.00");
    expect(detail.body.outstandingAmount).toBe("20000.00");
    expect(detail.body.paymentStatus).toBe("partially_paid");
    expect(detail.body.allocations).toHaveLength(2);
  });

  it("PRD 8.2 example: ₹1,00,000 received, ₹70,000 allocated, ₹30,000 unallocated; allocate the rest later", async () => {
    const { admin, agency, page } = await setup();
    const c1 = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "70000" });
    const c2 = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "40000" });

    const saved = await createPayment(admin, { agencyId: agency.id, amountReceived: "100000" });
    expect(saved.status).toBe(201);
    expect(saved.body.unallocatedAmount).toBe("100000.00");
    // Unallocated money does not reduce campaign outstanding.
    expect((await admin.get(`/api/campaigns/${c1.id}`)).body.outstandingAmount).toBe("70000.00");

    const alloc = await admin.post(`/api/payments/${saved.body.id}/allocations`).send({ allocations: [{ campaignId: c1.id, amount: "70000" }] });
    expect(alloc.status).toBe(201);
    expect(alloc.body.payment.allocatedAmount).toBe("70000.00");
    expect(alloc.body.payment.unallocatedAmount).toBe("30000.00");

    const later = await admin.post(`/api/payments/${saved.body.id}/allocations`).send({ allocations: [{ campaignId: c2.id, amount: "30000" }] });
    expect(later.status).toBe(201);
    expect(later.body.payment.unallocatedAmount).toBe("0.00");
    expect((await admin.get(`/api/campaigns/${c2.id}`)).body.outstandingAmount).toBe("10000.00");
  });

  it("splits one payment across several campaigns of the same agency", async () => {
    const { admin, agency, page } = await setup();
    const c1 = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "20000" });
    const c2 = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "50000" });
    const res = await createPayment(admin, {
      agencyId: agency.id,
      amountReceived: "60000",
      allocations: [
        { campaignId: c1.id, amount: "20000" },
        { campaignId: c2.id, amount: "40000" },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.allocations).toHaveLength(2);
    expect(res.body.allocations.map((a: { code: string }) => a.code).sort()).toEqual(["ALC-0001", "ALC-0002"]);
    expect((await admin.get(`/api/campaigns/${c1.id}`)).body.paymentStatus).toBe("paid");
    expect((await admin.get(`/api/campaigns/${c2.id}`)).body.paymentStatus).toBe("partially_paid");
  });

  it("rejects over-allocation against the payment", async () => {
    const { admin, agency, page } = await setup();
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "90000" });
    const res = await createPayment(admin, { agencyId: agency.id, amountReceived: "50000", allocations: [{ campaignId: c.id, amount: "60000" }] });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("exceeds_payment");
    expect(res.body.error.details.limit).toBe("50000.00");
    // Nothing was saved: the whole request rolled back.
    expect((await admin.get("/api/payments")).body.total).toBe(0);
  });

  it("rejects over-allocation against the campaign and names the limit", async () => {
    const { admin, agency, page } = await setup();
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "20000" });
    const res = await createPayment(admin, { agencyId: agency.id, amountReceived: "50000", allocations: [{ campaignId: c.id, amount: "25000" }] });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("exceeds_campaign");
    expect(res.body.error.details.limit).toBe("20000.00");
    expect(res.body.error.message).toContain("20,000.00");
  });

  it("rejects allocation to a campaign of a different agency", async () => {
    const { admin, agency } = await setup();
    const other = await createAgency(admin, "Bright Studios");
    const otherPage = await createPage(admin, other.id, "@brightpage");
    const c = await createCampaign(admin, { agencyId: other.id, pageId: otherPage.id, agreedAmount: "20000" });
    const res = await createPayment(admin, { agencyId: agency.id, amountReceived: "20000", allocations: [{ campaignId: c.id, amount: "20000" }] });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("agency_mismatch");
  });

  it("reversal needs a reason, keeps the row and restores both balances", async () => {
    const { admin, agency, page } = await setup();
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "30000" });
    const pay = await createPayment(admin, { agencyId: agency.id, amountReceived: "30000", allocations: [{ campaignId: c.id, amount: "30000" }] });
    const allocationId = pay.body.allocations[0].id;

    expect((await admin.post(`/api/allocations/${allocationId}/reverse`).send({})).status).toBe(400);
    const rev = await admin.post(`/api/allocations/${allocationId}/reverse`).send({ reason: "Wrong campaign" });
    expect(rev.status).toBe(200);
    expect(rev.body.status).toBe("reversed");
    expect(rev.body.reason).toBe("Wrong campaign");

    const campaign = await admin.get(`/api/campaigns/${c.id}`);
    expect(campaign.body.outstandingAmount).toBe("30000.00");
    expect(campaign.body.paymentStatus).toBe("unpaid");
    expect(campaign.body.allocations).toHaveLength(1);
    const payment = await admin.get(`/api/payments/${pay.body.id}`);
    expect(payment.body.unallocatedAmount).toBe("30000.00");

    expect((await admin.post(`/api/allocations/${allocationId}/reverse`).send({ reason: "again" })).status).toBe(422);
  });

  it("flags a duplicate UTR and records the override reason", async () => {
    const { admin, agency } = await setup();
    const first = await createPayment(admin, { agencyId: agency.id, amountReceived: "1000", utr: "UTR123" });
    expect(first.status).toBe(201);
    const dup = await createPayment(admin, { agencyId: agency.id, amountReceived: "1000", utr: "UTR123" });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("duplicate_utr");
    expect(dup.body.error.details.existing.code).toBe("PAY-0001");
    const ok = await createPayment(admin, { agencyId: agency.id, amountReceived: "1000", utr: "UTR123", utrOverrideReason: "Bank split one transfer" });
    expect(ok.status).toBe(201);
  });

  it("cannot cancel a payment that still has allocations; can after reversal", async () => {
    const { admin, agency, page } = await setup();
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "5000" });
    const pay = await createPayment(admin, { agencyId: agency.id, amountReceived: "5000", allocations: [{ campaignId: c.id, amount: "5000" }] });
    expect((await admin.post(`/api/payments/${pay.body.id}/cancel`).send({ reason: "x" })).status).toBe(422);
    await admin.post(`/api/allocations/${pay.body.allocations[0].id}/reverse`).send({ reason: "undo" });
    const cancel = await admin.post(`/api/payments/${pay.body.id}/cancel`).send({ reason: "Bounced cheque" });
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe("cancelled");
  });

  it("Admin with payment.create but not allocation.create can save but not allocate", async () => {
    const admin = await asAdmin(["agency.view", "agency.create", "page.view", "page.create", "campaign.view", "campaign.create", "payment.view", "payment.create"]);
    const agency = await createAgency(admin);
    const page = await createPage(admin, agency.id);
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "5000" });
    expect((await createPayment(admin, { agencyId: agency.id, amountReceived: "5000" })).status).toBe(201);
    expect((await createPayment(admin, { agencyId: agency.id, amountReceived: "5000", allocations: [{ campaignId: c.id, amount: "5000" }] })).status).toBe(403);
  });

  it("summary totals reflect campaigns and payments", async () => {
    const { admin, agency, page } = await setup();
    const c = await createCampaign(admin, { agencyId: agency.id, pageId: page.id, agreedAmount: "50000", campaignDate: "2020-01-01", dueDate: "2020-02-01" });
    await createPayment(admin, { agencyId: agency.id, amountReceived: "30000", allocations: [{ campaignId: c.id, amount: "20000" }] });
    const res = await admin.get("/api/summary");
    expect(res.status).toBe(200);
    expect(res.body.totalCampaignValue).toBe("50000.00");
    expect(res.body.totalAllocated).toBe("20000.00");
    expect(res.body.totalOutstanding).toBe("30000.00");
    expect(res.body.totalUnallocated).toBe("10000.00");
    expect(res.body.totalOverdue).toBe("30000.00");
    expect(res.body.partiallyPaidCount).toBe(1);
    expect(res.body.overdueCount).toBe(1);
  });
});
