import { OrgFailure } from "./orgFailure";
import type { SqlRow } from "../types/core.types";

/** Narrow SQL row columns without casts. A wrong type means the stored schema and the code disagree. */
export function text(row: SqlRow, column: string): string {
  const value = row[column];
  if (typeof value !== "string") throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  return value;
}

export function nullableText(row: SqlRow, column: string): string | null {
  const value = row[column];
  if (value === null) return null;
  if (typeof value !== "string") throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  return value;
}

export function integer(row: SqlRow, column: string): number {
  const value = row[column];
  if (typeof value !== "number" || !Number.isInteger(value)) throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  return value;
}

/** Any finite number, for REAL columns and sums over them. */
export function numeric(row: SqlRow, column: string): number {
  const value = row[column];
  if (typeof value !== "number" || !Number.isFinite(value)) throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  return value;
}

export function nullableInteger(row: SqlRow, column: string): number | null {
  return row[column] === null ? null : integer(row, column);
}

/** Parses stored JSON through its contract schema. */
export function jsonColumn<T>(row: SqlRow, column: string, schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }): T {
  let value: unknown;
  try {
    value = JSON.parse(text(row, column));
  } catch {
    throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  return parsed.data;
}
