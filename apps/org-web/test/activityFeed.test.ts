import { describe, expect, it } from "vitest";
import type { ActivityEvent } from "@shared/types/org-server/activity.types";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import { activityCsv, collectActivity, groupByDay } from "@/logic/activityFeed";
import { csvText } from "@/logic/csv";
import { formatDay } from "@/logic/dates";

const renamed = (seq: number, name = "Acme", at = "2026-12-22T12:00:00.000Z"): ActivityEvent => ({ seq, at, actorId: "user_gone", payload: { kind: "org.renamed", name } });

/** Serves `count` events, newest first, the way the org server pages them. */
function pagedClient(count: number): Pick<OrgServerClient, "run"> & { readonly requests: unknown[] } {
  const requests: unknown[] = [];
  const run = async (action: { readonly before: number | null; readonly limit: number }) => {
    requests.push(action);
    const start = (action.before ?? count + 1) - 1;
    const events = Array.from({ length: Math.min(action.limit, start) }, (_, index) => renamed(start - index));
    const last = start - events.length + 1;
    return { events, nextBefore: last > 1 ? last : null };
  };
  return { requests, run: run as unknown as OrgServerClient["run"] };
}

describe("activity", () => {
  it("exports every matching page and says when it stopped early", async () => {
    const client = pagedClient(250);
    const signal = new AbortController().signal;
    const all = await collectActivity(client, "org_a", { category: "org" }, signal);
    expect([all.events.length, all.truncated]).toEqual([250, false]);
    expect(client.requests).toMatchObject([{ filter: { category: "org" } }, { before: 151 }, { before: 51 }]);
    const some = await collectActivity(pagedClient(250), "org_a", {}, signal, 120);
    expect([some.events.length, some.truncated]).toEqual([120, true]);
  });

  it("writes CSV that spreadsheets read as text", () => {
    expect(csvText([["a,b", 'say "hi"', null, 3]])).toBe('"a,b","say ""hi""",,3');
    expect(csvText([["=HYPERLINK(1)", "-2", -2]])).toBe("'=HYPERLINK(1),'-2,-2");
    expect(activityCsv([renamed(1)], []).split("\r\n")[1]).toBe("2026-12-22T12:00:00.000Z,org.renamed,A former member renamed the organisation to Acme,A former member,user_gone,");
  });

  it("groups by the viewer's calendar day", () => {
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const event = (seq: number, iso: string) => ({ seq, at: iso, category: "org" as const, summary: "", detail: null });
    expect(groupByDay([event(3, at(22, 9)), event(2, at(22, 0)), event(1, at(21, 23))]).map((day) => day.events.length)).toEqual([2, 1]);
    const now = new Date(2026, 11, 22, 10).getTime();
    expect([formatDay(at(22, 0), now), formatDay(at(21, 23), now)]).toEqual(["Today", "Yesterday"]);
    expect(formatDay(at(20, 12), now)).toMatch(/2026/);
  });
});
