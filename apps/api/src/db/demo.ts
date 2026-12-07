/**
 * Demo data: realistic agencies, pages, campaigns and payments over the last nine months,
 * inserted through the real services so IDs, validation and audit rows match production
 * behaviour. Deterministic (seeded PRNG). Never runs when campaigns already exist unless --force.
 *
 *   pnpm db:demo          # fill
 *   pnpm db:demo:wipe     # remove business data, keep users
 */
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { todayInBusinessTimezone } from "@taggify/shared";
import { db, pool } from "./client.js";
import { campaigns, users } from "./schema.js";
import { createAgency } from "../modules/agencies/service.js";
import { createPage } from "../modules/pages/service.js";
import { createCampaign } from "../modules/campaigns/service.js";
import { createPayment } from "../modules/payments/service.js";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const AGENCIES = [
  { name: "Acme Media Pvt Ltd", contactPerson: "Riya Sharma", phone: "9876501234" },
  { name: "Bright Studios", contactPerson: "Karan Mehta", phone: "9822001122" },
  { name: "Nimbus Digital", contactPerson: "Ananya Rao", phone: "9811122233" },
  { name: "Saffron Creative", contactPerson: "Vikram Nair", phone: "9900112233" },
  { name: "Lumen Advertising", contactPerson: "Priya Iyer", phone: "9845098450" },
  { name: "Orbit Brands", contactPerson: "Dev Malhotra", phone: "9898989898" },
  { name: "Peak Reach Agency", contactPerson: "Sneha Kulkarni", phone: "9765432109" },
  { name: "Juniper Collective", contactPerson: "Arjun Bose", phone: "9777011223" },
];
const PAGES = [
  { name: "@foodiesdaily", platform: "instagram" as const },
  { name: "@travelwithtaggify", platform: "instagram" as const },
  { name: "Taggify Tech", platform: "youtube" as const },
  { name: "@fitlifemumbai", platform: "instagram" as const },
  { name: "Home & Decor Hub", platform: "facebook" as const },
  { name: "@gadgetgully", platform: "instagram" as const },
];
const CAMPAIGN_NAMES = ["Diwali launch reel", "Monsoon sale story", "Product unboxing", "Brand collab post", "Festive giveaway", "Summer collection", "App download drive", "Review video", "Store opening", "Weekend flash sale"];
const MODES = ["neft", "upi", "imps", "rtgs", "bank_transfer"] as const;

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function demo(force = false) {
  const [existing] = await db.select({ n: count() }).from(campaigns);
  if ((existing?.n ?? 0) > 0 && !force) {
    console.log(`The database already has ${existing!.n} campaigns. Run "pnpm db:demo:wipe" first, or "pnpm db:demo -- --force" to add on top.`);
    return;
  }
  const [actorRow] = await db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.role, "super_admin"), isNull(users.deletedAt))).limit(1);
  if (!actorRow) throw new Error("No Super Admin found. Run pnpm db:seed first.");
  const actor = { id: actorRow.id, name: actorRow.name };
  const rand = rng(20261204);
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!;
  const today = todayInBusinessTimezone();

  const agencyRows = [];
  for (const a of AGENCIES) agencyRows.push(await createAgency(actor, { ...a, email: `${a.contactPerson.split(" ")[0]!.toLowerCase()}@${a.name.split(" ")[0]!.toLowerCase()}.example`, confirmDuplicate: true }, null));
  // Every agency owns its own pages (two or three each); names stay unique per agency.
  const pagesByAgency = new Map<string, { id: string }[]>();
  let pageCount = 0;
  for (const [i, agency] of agencyRows.entries()) {
    const own = [];
    const n = 2 + (i % 2);
    for (let k = 0; k < n; k++) {
      const base = PAGES[(i * 2 + k) % PAGES.length]!;
      const suffix = agency.name.split(" ")[0]!.toLowerCase();
      own.push(await createPage(actor, { agencyId: agency.id, name: base.name.startsWith("@") ? `${base.name}.${suffix}` : `${base.name} (${agency.name.split(" ")[0]})`, platform: base.platform, handle: undefined, notes: undefined }, null));
      pageCount++;
    }
    pagesByAgency.set(agency.id, own);
  }

  // Campaigns: ~60 spread over the last 270 days; amounts 15k–3L; most have due dates 30 days after the campaign date.
  const campaignRows: { id: string; agencyId: string; campaignDate: string; amount: number }[] = [];
  for (let i = 0; i < 60; i++) {
    const agency = pick(agencyRows);
    const own = pagesByAgency.get(agency.id)!;
    const page = pick(own);
    // About one campaign in five runs on two of the agency's pages for one agreed amount.
    const second = own.find((p) => p.id !== page.id);
    const pageIds = second && rand() < 0.2 ? [page.id, second.id] : [page.id];
    const daysAgo = Math.floor(rand() * 270);
    const campaignDate = addDays(today, -daysAgo);
    const amount = Math.round((15000 + rand() * 285000) / 500) * 500;
    const hasDue = rand() < 0.8;
    const c = await createCampaign(
      actor,
      {
        agencyId: agency.id,
        pageIds,
        name: pick(CAMPAIGN_NAMES),
        campaignDate,
        agreedAmount: `${amount}.00`,
        dueDate: hasDue ? addDays(campaignDate, 30) : undefined,
        postUrl: rand() < 0.5 ? `https://instagram.com/p/${Math.random().toString(36).slice(2, 10)}` : undefined,
        description: undefined,
        remarks: undefined,
      },
      null,
    );
    campaignRows.push({ id: c.id, agencyId: agency.id, campaignDate, amount });
  }

  // Payments: for each agency, pay off older campaigns first; some fully, some partially, some split, some unallocated.
  let paymentCount = 0;
  for (const agency of agencyRows) {
    const mine = campaignRows.filter((c) => c.agencyId === agency.id).sort((a, b) => a.campaignDate.localeCompare(b.campaignDate));
    const outstanding = new Map(mine.map((c) => [c.id, c.amount]));
    const payUpTo = Math.floor(mine.length * (0.45 + rand() * 0.4)); // leave the newest unpaid
    let idx = 0;
    while (idx < payUpTo) {
      const batch = mine.slice(idx, idx + (rand() < 0.3 ? 2 : 1)); // sometimes one payment covers two campaigns
      idx += batch.length;
      const partial = rand() < 0.3;
      const allocations = batch.map((c) => {
        const due = outstanding.get(c.id)!;
        const amt = partial ? Math.round((due * (0.3 + rand() * 0.5)) / 100) * 100 : due;
        outstanding.set(c.id, due - amt);
        return { campaignId: c.id, amount: `${amt}.00` };
      });
      const total = allocations.reduce((s, a) => s + Number(a.amount), 0);
      const extra = rand() < 0.2 ? Math.round((rand() * 20000) / 500) * 500 : 0; // leaves an unallocated balance
      const latest = batch[batch.length - 1]!.campaignDate;
      const paymentDate = addDays(latest, 5 + Math.floor(rand() * 40));
      if (paymentDate > today) continue;
      await createPayment(
        actor,
        {
          agencyId: agency.id,
          paymentDate,
          amountReceived: `${total + extra}.00`,
          paymentMode: pick(MODES),
          utr: `UTR${String(20261200 + paymentCount).padStart(8, "0")}${Math.floor(rand() * 900 + 100)}`,
          bankAccount: undefined,
          remarks: undefined,
          utrOverrideReason: undefined,
          allocations,
        },
        null,
      );
      paymentCount++;
    }
  }
  console.log(`Demo data created: ${agencyRows.length} agencies, ${pageCount} pages, ${campaignRows.length} campaigns, ${paymentCount} payments.`);
}

export async function wipe() {
  await db.execute(sql`
    TRUNCATE TABLE attachments, payment_allocations, payments, campaigns, pages, agencies RESTART IDENTITY CASCADE;
    DELETE FROM audit_logs WHERE entity IN ('agency','page','campaign','payment','allocation','attachment');
    ALTER SEQUENCE agency_code_seq RESTART WITH 1;
    ALTER SEQUENCE page_code_seq RESTART WITH 1;
    ALTER SEQUENCE campaign_code_seq RESTART WITH 1;
    ALTER SEQUENCE payment_code_seq RESTART WITH 1;
    ALTER SEQUENCE allocation_code_seq RESTART WITH 1;
  `);
  console.log("Business data removed. Users and sign-in history are kept.");
}

const mode = process.argv[2];
const run = mode === "wipe" ? wipe() : demo(process.argv.includes("--force"));
run
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
