import { activityPayloadSchema } from "@shared/org-server/activity";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { nowIso, type OrgContext } from "./context";
import { integer, jsonColumn, nullableText, text } from "./rows";
import type { ActivityEvent, ActivityPayload, ListActivityResponse } from "@shared/types/org-server/activity.types";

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

/** Newest first. `before` pages to older events. */
export function listActivity(context: OrgContext, before: number | null, limit: number): ListActivityResponse {
  const size = Math.min(Math.max(limit, 1), ORG_LIMITS.activityPageMaxSize);
  const rows = before === null
    ? context.db.all("SELECT * FROM activity ORDER BY seq DESC LIMIT ?", size + 1)
    : context.db.all("SELECT * FROM activity WHERE seq < ? ORDER BY seq DESC LIMIT ?", before, size + 1);
  const events = rows.slice(0, size).map((row): ActivityEvent => ({
    seq: integer(row, "seq"),
    at: text(row, "at"),
    actorId: nullableText(row, "actor_id"),
    payload: jsonColumn(row, "payload_json", activityPayloadSchema)
  }));
  const last = events.at(-1);
  return { events, nextBefore: rows.length > size && last !== undefined ? last.seq : null };
}
