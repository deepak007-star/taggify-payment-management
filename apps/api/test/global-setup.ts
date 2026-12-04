/**
 * Runs once before the test files: creates the test database if it is missing and
 * applies migrations. Uses TEST_DATABASE_URL from the repository .env.
 */
import { config } from "dotenv";
import { resolve } from "node:path";
import pg from "pg";

config({ path: resolve(import.meta.dirname, "../../../.env") });

export default async function globalSetup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set in .env");

  const target = new URL(url);
  const dbName = target.pathname.replace(/^\//, "");
  const admin = new URL(url);
  admin.pathname = "/postgres";

  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (exists.rowCount === 0) {
      await client.query(`CREATE DATABASE "${dbName}"`);
    }
  } finally {
    await client.end();
  }

  process.env.NODE_ENV = "test";
  const { runMigrations } = await import("../src/db/migrate.js");
  const { pool } = await import("../src/db/client.js");
  await runMigrations();
  await pool.end();
}
