import type { DbOrTx } from "../db/client.js";
import { auditLogs } from "../db/schema.js";

export type Actor = { id: string; name: string } | null;

export type AuditEntry = {
  entity:
    | "user"
    | "permissions"
    | "agency"
    | "page"
    | "campaign"
    | "payment"
    | "allocation"
    | "attachment"
    | "session";
  recordId: string;
  recordCode?: string | null;
  action: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  ip?: string | null;
};

/**
 * Writes one audit row. Call it inside the same transaction as the change so a
 * failed write rolls both back (PRD 12).
 */
export async function writeAudit(db: DbOrTx, actor: Actor, entry: AuditEntry): Promise<void> {
  await writeAuditMany(db, actor, [entry]);
}

/** Several audit rows in one insert, for batch changes. */
export async function writeAuditMany(db: DbOrTx, actor: Actor, entries: AuditEntry[]): Promise<void> {
  if (entries.length === 0) return;
  await db.insert(auditLogs).values(
    entries.map((entry) => ({
      actorId: actor?.id ?? null,
      actorName: actor?.name ?? null,
      entity: entry.entity,
      recordId: entry.recordId,
      recordCode: entry.recordCode ?? null,
      action: entry.action,
      before: entry.before === undefined ? null : stripSecrets(entry.before),
      after: entry.after === undefined ? null : stripSecrets(entry.after),
      reason: entry.reason ?? null,
      ip: entry.ip ?? null,
    })),
  );
}

const SECRET_KEYS = new Set(["passwordHash", "password", "tokenHash"]);

function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEYS.has(k)) continue;
      out[k] = v instanceof Date ? v.toISOString() : stripSecrets(v);
    }
    return out;
  }
  return value;
}

/** Returns only the keys whose values differ, for compact before/after records. */
export function diff<T extends Record<string, unknown>>(before: T, after: T): { before: Partial<T>; after: Partial<T> } {
  const b: Partial<T> = {};
  const a: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      b[key] = before[key];
      a[key] = after[key];
    }
  }
  return { before: b, after: a };
}
