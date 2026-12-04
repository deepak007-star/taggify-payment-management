import { asc, desc, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

export type Sortable = PgColumn | SQL;

/** Picks the sort column from a whitelist, falling back to the default. */
export function orderBy(
  columns: Record<string, Sortable>,
  sort: string | undefined,
  dir: "asc" | "desc",
  fallback: string,
): SQL {
  const col = (sort && columns[sort]) || columns[fallback];
  if (!col) throw new Error(`No sortable column ${fallback}`);
  return dir === "asc" ? asc(col) : desc(col);
}

export function offsetOf(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}
