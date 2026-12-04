import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { databaseUrl } from "../env.js";
import * as schema from "./schema.js";

// Return NUMERIC as strings (default) so money never passes through a float.
// DATE columns also come back as plain "YYYY-MM-DD" strings instead of JS Dates.
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: databaseUrl,
  max: 10,
});

export const db = drizzle(pool, { schema, casing: "snake_case" });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;
