import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { databaseUrl } from "../env.js";
import * as schema from "./schema.js";

// Return NUMERIC as strings (default) so money never passes through a float.
// DATE columns also come back as plain "YYYY-MM-DD" strings instead of JS Dates.
pg.types.setTypeParser(1082, (v) => v);

// The database is usually a network hop away, so opening a connection (TCP + TLS + auth)
// costs several round-trips. Keep idle connections for five minutes instead of pg's
// default ten seconds, so a click after a short pause does not pay for a new one.
export const pool = new pg.Pool({
  connectionString: databaseUrl,
  max: 10,
  idleTimeoutMillis: 5 * 60_000,
  keepAlive: true,
});
// An idle connection dropped by the server must not crash the process; the pool replaces it.
pool.on("error", (err) => console.error("Idle database connection error", err.message));

export const db = drizzle(pool, { schema, casing: "snake_case" });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;
