import type { SqlDatabase } from "../types/core.types";
import { integer } from "./rows";

/** Numbers this server keeps about an org for itself. Erased with the org. */
export function metaNumber(db: SqlDatabase, key: string): number | null {
  const row = db.all("SELECT value FROM schema_meta WHERE key = ?", key)[0];
  return row === undefined ? null : integer(row, "value");
}

export function setMetaNumber(db: SqlDatabase, key: string, value: number): void {
  db.run("INSERT INTO schema_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, value);
}
