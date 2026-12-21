import type { SqlValue } from "./core.types";

/** The usage rows one summary covers: an inclusive UTC day range, narrowed to one member unless the caller sees the org. */
export interface UsageRowFilter {
  readonly from: string;
  readonly to: string;
  readonly userId: string | null;
}

/** A `WHERE` clause over `usage_records u` with its bound parameters. */
export interface UsageWhereClause {
  readonly sql: string;
  readonly params: readonly SqlValue[];
}
