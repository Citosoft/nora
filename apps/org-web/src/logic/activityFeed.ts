import { presentActivityEvent } from "@shared/org-server/activityPresentation";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { resolveMemberName } from "@shared/org-server/memberPresentation";
import type { ActivityEvent, ActivityFilter, PresentedActivityEvent } from "@shared/types/org-server/activity.types";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { ActivityDay, ActivityExport } from "@/types/activity.types";
import { csvText } from "./csv";
import { localDayKey } from "./dates";

/** Keeps one export well inside the server's request limit. */
export const ACTIVITY_EXPORT_MAX = 5_000;

/** Splits newest-first events into days on the viewer's calendar. */
export function groupByDay(events: readonly PresentedActivityEvent[]): readonly ActivityDay[] {
  const days = new Map<string, PresentedActivityEvent[]>();
  for (const event of events) {
    const key = localDayKey(event.at);
    const day = days.get(key);
    if (day) day.push(event);
    else days.set(key, [event]);
  }
  return [...days].map(([key, dayEvents]) => ({ key, events: dayEvents }));
}

/** Reads every matching event, not only those on screen, newest first up to `max`. */
export async function collectActivity(client: Pick<OrgServerClient, "run">, orgId: string, filter: ActivityFilter, signal: AbortSignal, max = ACTIVITY_EXPORT_MAX): Promise<ActivityExport> {
  const events: ActivityEvent[] = [];
  let before: number | null = null;
  do {
    const page: Awaited<ReturnType<typeof client.run<"list-activity">>> =
      await client.run({ kind: "list-activity", orgId, before, limit: ORG_LIMITS.activityPageMaxSize, filter }, signal);
    events.push(...page.events);
    before = page.nextBefore;
  } while (before !== null && events.length < max);
  return { events: events.slice(0, max), truncated: before !== null || events.length > max };
}

/** Times are UTC, and IDs are included so people who have left can still be told apart. */
export function activityCsv(events: readonly ActivityEvent[], members: readonly OrgMember[]): string {
  const header = ["time_utc", "event", "description", "actor", "actor_id", "affected_member_id"];
  return csvText([header, ...events.map((event) => [
    event.at, event.payload.kind, presentActivityEvent(event, members).summary, resolveMemberName(event.actorId, members), event.actorId,
    "userId" in event.payload ? event.payload.userId : null
  ])]);
}
