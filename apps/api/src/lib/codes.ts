import { sql } from "drizzle-orm";
import type { DbOrTx } from "../db/client.js";

/**
 * Human-readable IDs (PRD 9.4: every record has a unique ID). Each entity has its
 * own Postgres sequence; the number is zero-padded to four digits and grows past
 * that naturally (AGY-10000).
 */
const SEQUENCES = {
  agency: { seq: "agency_code_seq", prefix: "AGY" },
  page: { seq: "page_code_seq", prefix: "PG" },
  campaign: { seq: "campaign_code_seq", prefix: "CMP" },
  payment: { seq: "payment_code_seq", prefix: "PAY" },
  allocation: { seq: "allocation_code_seq", prefix: "ALC" },
} as const;

export type CodedEntity = keyof typeof SEQUENCES;

export async function nextCode(db: DbOrTx, entity: CodedEntity): Promise<string> {
  const { seq, prefix } = SEQUENCES[entity];
  const result = await db.execute<{ n: string }>(sql`SELECT nextval(${seq}) AS n`);
  const n = Number(result.rows[0]?.n ?? 0);
  return `${prefix}-${String(n).padStart(4, "0")}`;
}
