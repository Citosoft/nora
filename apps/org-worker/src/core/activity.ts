import { ACTIVITY_KIND_CATEGORIES, activityPayloadSchema } from "@shared/org-server/activity";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { nowIso, type OrgContext } from "./context";
import { integer, jsonColumn, nullableText, text } from "./rows";
import type { ActivityEvent, ActivityFilter, ActivityPayload, ListActivityResponse } from "@shared/types/org-server/activity.types";
import type { SqlValue } from "../types/core.types";

/** Appends to the org's activity feed and queues the live event. Call inside the operation's transaction. */
export function appendActivity(context: OrgContext, actorId: string | null, payload: ActivityPayload): ActivityEvent {
  const at = nowIso(context);
  context.db.run("INSERT INTO activity (at, actor_id, payload_json) VALUES (?, ?, ?)", at, actorId, JSON.stringify(payload));
  const event: ActivityEvent = { seq: latestActivitySeq(context), at, actorId, payload };
  context.effects.events.push({ type: "activity", event });
  return event;
}

export function latestActivitySeq(context: OrgContext): number {
  const row = context.db.all("SELECT COALESCE(MAX(seq), 0) AS seq FROM activity")[0];
  return row === undefined ? 0 : integer(row, "seq");
}

function activityConditions(before: number | null, { category, memberId }: ActivityFilter): { readonly clauses: readonly string[]; readonly params: readonly SqlValue[] } {
  const clauses: string[] = [];
  const params: SqlValue[] = [];
  if (before !== null) { clauses.push("seq < ?"); params.push(before); }
  if (category !== undefined) {
    const kinds = Object.entries(ACTIVITY_KIND_CATEGORIES).filter(([, group]) => group === category).map(([kind]) => kind);
    clauses.push(`json_extract(payload_json, '$.kind') IN (${kinds.map(() => "?").join(", ")})`);
    params.push(...kinds);
  }
  if (memberId !== undefined) { clauses.push("(actor_id = ? OR json_extract(payload_json, '$.userId') = ?)"); params.push(memberId, memberId); }
  return { clauses, params };
}

/** Newest first. `before` pages to older events. */
export function listActivity(context: OrgContext, before: number | null, limit: number, filter: ActivityFilter = {}): ListActivityResponse {
  const size = Math.min(Math.max(limit, 1), ORG_LIMITS.activityPageMaxSize);
  const { clauses, params } = activityConditions(before, filter);
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")} ` : "";
  const rows = context.db.all(`SELECT * FROM activity ${where}ORDER BY seq DESC LIMIT ?`, ...params, size + 1);
  const events = rows.slice(0, size).map((row): ActivityEvent => ({
    seq: integer(row, "seq"),
    at: text(row, "at"),
    actorId: nullableText(row, "actor_id"),
    payload: jsonColumn(row, "payload_json", activityPayloadSchema)
  }));
  const last = events.at(-1);
  return { events, nextBefore: rows.length > size && last !== undefined ? last.seq : null };
}
