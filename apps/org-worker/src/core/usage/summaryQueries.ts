import { botAvatarSchema } from "@shared/bots/contracts";
import { usageCategorySchema, usageToolCategorySchema } from "@shared/org-server/usage";
import type { UsageSummary } from "@shared/types/org-server/usage.types";
import type { OrgContext } from "../context";
import { OrgFailure } from "../orgFailure";
import { integer, nullableText, numeric, text } from "../rows";
import type { SqlRow } from "../../types/core.types";
import type { UsageRowFilter, UsageWhereClause } from "../../types/usage.types";

type CostTotal = UsageSummary["totals"]["costs"][number];

/** Open-ended breakdowns (models, origins, tools) return their busiest entries only, so a response stays small. */
const BREAKDOWN_MAX_ENTRIES = 100;
const TOOL_MAX_ENTRIES = 50;

const RUN_COUNTS = "COUNT(*) AS runs, COALESCE(SUM(u.outcome = 'failed'), 0) AS failed_runs";
const TOKEN_TOTALS = "COALESCE(SUM(u.input_tokens), 0) AS input_tokens, COALESCE(SUM(u.output_tokens), 0) AS output_tokens";

function where(filter: UsageRowFilter): UsageWhereClause {
  return filter.userId === null
    ? { sql: "WHERE u.day >= ? AND u.day <= ?", params: [filter.from, filter.to] }
    : { sql: "WHERE u.day >= ? AND u.day <= ? AND u.user_id = ?", params: [filter.from, filter.to, filter.userId] };
}

function select(context: OrgContext, filter: UsageRowFilter, build: (whereSql: string) => string): SqlRow[] {
  const clause = where(filter);
  return context.db.all(build(clause.sql), ...clause.params);
}

function runCounts(row: SqlRow): { runs: number; failedRuns: number } {
  return { runs: integer(row, "runs"), failedRuns: integer(row, "failed_runs") };
}

function parsed<T>(row: SqlRow, column: string, schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } }): T {
  const result = schema.safeParse(row[column]);
  if (!result.success) throw new OrgFailure("internal", `Unexpected value in ${column}.`);
  return result.data;
}

/** A missing or unreadable avatar only costs the picture, so it reads as null rather than failing the summary. */
function nullableAvatar(row: SqlRow, column: string): UsageSummary["byOrigin"][number]["botAvatar"] {
  const value = row[column];
  if (typeof value !== "string") return null;
  try {
    const result = botAvatarSchema.safeParse(JSON.parse(value));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Sums of REAL amounts pick up float noise; six decimals is finer than any provider reports. */
function roundCost(amount: number): number {
  return Math.round(amount * 1_000_000) / 1_000_000;
}

/** Spend can't be added across currencies, so each currency keeps its own total. */
function costTotal(row: SqlRow): CostTotal {
  return { currency: text(row, "currency"), amount: roundCost(numeric(row, "amount")) };
}

export function queryTotals(context: OrgContext, filter: UsageRowFilter): UsageSummary["totals"] {
  const row = select(context, filter, (whereSql) =>
    `SELECT ${RUN_COUNTS}, ${TOKEN_TOTALS}, COALESCE(SUM(u.duration_ms), 0) AS duration_ms,
       COUNT(DISTINCT u.user_id) AS active_members
     FROM usage_records u ${whereSql}`)[0];
  if (row === undefined) throw new OrgFailure("internal", "Usage totals query returned no row.");
  const costs = select(context, filter, (whereSql) =>
    `SELECT u.cost_currency AS currency, SUM(u.cost_amount) AS amount
     FROM usage_records u ${whereSql} AND u.cost_currency IS NOT NULL
     GROUP BY u.cost_currency ORDER BY amount DESC, currency`).map(costTotal);
  return {
    ...runCounts(row),
    inputTokens: integer(row, "input_tokens"),
    outputTokens: integer(row, "output_tokens"),
    durationMs: integer(row, "duration_ms"),
    costs,
    activeMembers: integer(row, "active_members")
  };
}

export function queryByDay(context: OrgContext, filter: UsageRowFilter): UsageSummary["byDay"] {
  return select(context, filter, (whereSql) =>
    `SELECT u.day AS day, ${RUN_COUNTS}, COUNT(DISTINCT u.user_id) AS active_members
     FROM usage_records u ${whereSql} GROUP BY u.day ORDER BY u.day`)
    .map((row) => ({ day: text(row, "day"), ...runCounts(row), activeMembers: integer(row, "active_members") }));
}

/** Members who have since left still appear, with no name, so totals and the per-member list agree. */
export function queryByMember(context: OrgContext, filter: UsageRowFilter): UsageSummary["byMember"] {
  const costsByUser = new Map<string, CostTotal[]>();
  const costRows = select(context, filter, (whereSql) =>
    `SELECT u.user_id AS user_id, u.cost_currency AS currency, SUM(u.cost_amount) AS amount
     FROM usage_records u ${whereSql} AND u.cost_currency IS NOT NULL
     GROUP BY u.user_id, u.cost_currency ORDER BY amount DESC, currency`);
  for (const row of costRows) {
    const userId = text(row, "user_id");
    costsByUser.set(userId, [...(costsByUser.get(userId) ?? []), costTotal(row)]);
  }
  return select(context, filter, (whereSql) =>
    `SELECT u.user_id AS user_id, m.name AS name, ${RUN_COUNTS}, COALESCE(SUM(u.duration_ms), 0) AS duration_ms
     FROM usage_records u LEFT JOIN members m ON m.user_id = u.user_id ${whereSql}
     GROUP BY u.user_id ORDER BY runs DESC, u.user_id`)
    .map((row) => {
      const userId = text(row, "user_id");
      return { userId, name: nullableText(row, "name"), ...runCounts(row), durationMs: integer(row, "duration_ms"), costs: costsByUser.get(userId) ?? [] };
    });
}

export function queryByCategory(context: OrgContext, filter: UsageRowFilter): UsageSummary["byCategory"] {
  return select(context, filter, (whereSql) =>
    `SELECT u.category AS category, ${RUN_COUNTS}
     FROM usage_records u ${whereSql} GROUP BY u.category ORDER BY runs DESC, u.category`)
    .map((row) => ({ category: parsed(row, "category", usageCategorySchema), ...runCounts(row) }));
}

export function queryByModel(context: OrgContext, filter: UsageRowFilter): UsageSummary["byModel"] {
  return select(context, filter, (whereSql) =>
    `SELECT u.provider AS provider, u.model AS model, ${RUN_COUNTS}, ${TOKEN_TOTALS}
     FROM usage_records u ${whereSql} GROUP BY u.provider, u.model ORDER BY runs DESC, u.provider, u.model LIMIT ${BREAKDOWN_MAX_ENTRIES}`)
    .map((row) => ({
      provider: text(row, "provider"),
      model: nullableText(row, "model"),
      ...runCounts(row),
      inputTokens: integer(row, "input_tokens"),
      outputTokens: integer(row, "output_tokens")
    }));
}

/**
 * Groups by origin and bot name; each group shows the avatar from its most recent record. SQLite fills a bare column
 * from the row that produced the query's single `MAX()`, so `bot_avatar_json` comes from the latest finished record.
 */
export function queryByOrigin(context: OrgContext, filter: UsageRowFilter): UsageSummary["byOrigin"] {
  return select(context, filter, (whereSql) =>
    `SELECT u.origin AS origin, u.bot_name AS bot_name, MAX(u.finished_at) AS last_finished_at, u.bot_avatar_json AS bot_avatar_json,
       ${RUN_COUNTS}
     FROM usage_records u ${whereSql} GROUP BY u.origin, u.bot_name ORDER BY runs DESC, u.origin, u.bot_name LIMIT ${BREAKDOWN_MAX_ENTRIES}`)
    .map((row) => ({
      origin: text(row, "origin"),
      botName: nullableText(row, "bot_name"),
      botAvatar: nullableAvatar(row, "bot_avatar_json"),
      ...runCounts(row)
    }));
}

/** Tool counts live in each record's `tools_json`; SQLite's `json_each` sums them without loading rows into JS. */
export function queryByTool(context: OrgContext, filter: UsageRowFilter): UsageSummary["byTool"] {
  return select(context, filter, (whereSql) =>
    // Aliases differ from `usage_records` columns, which `GROUP BY` would otherwise pick first (as with `category`).
    `SELECT json_extract(t.value, '$.name') AS tool_name, json_extract(t.value, '$.category') AS tool_category,
       SUM(json_extract(t.value, '$.calls')) AS calls, SUM(json_extract(t.value, '$.failed')) AS failed
     FROM usage_records u, json_each(u.tools_json) t ${whereSql}
     GROUP BY tool_name, tool_category ORDER BY calls DESC, tool_name LIMIT ${TOOL_MAX_ENTRIES}`)
    .map((row) => ({
      name: text(row, "tool_name"),
      category: parsed(row, "tool_category", usageToolCategorySchema),
      calls: integer(row, "calls"),
      failed: integer(row, "failed")
    }));
}
