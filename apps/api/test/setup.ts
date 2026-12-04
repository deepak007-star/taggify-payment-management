import { sql } from "drizzle-orm";
import { afterAll, beforeEach } from "vitest";
import { db, pool } from "../src/db/client.js";

/** Every test starts from an empty database with fresh ID sequences. */
beforeEach(async () => {
  await db.execute(sql`
    TRUNCATE TABLE audit_logs, attachments, payment_allocations, payments, campaigns, pages, agencies,
      user_permissions, sessions, users RESTART IDENTITY CASCADE
  `);
  await db.execute(sql`
    ALTER SEQUENCE agency_code_seq RESTART WITH 1;
    ALTER SEQUENCE page_code_seq RESTART WITH 1;
    ALTER SEQUENCE campaign_code_seq RESTART WITH 1;
    ALTER SEQUENCE payment_code_seq RESTART WITH 1;
    ALTER SEQUENCE allocation_code_seq RESTART WITH 1;
  `);
});

afterAll(async () => {
  await pool.end();
});
