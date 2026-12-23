import { useCallback, useState } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";
import type { ActivityFilter, ListActivityResponse } from "@shared/types/org-server/activity.types";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { ActivityFeed, OlderActivity } from "@/types/activity.types";
import { useLoad } from "./useLoad";
import { useOrgAction } from "./useOrgAction";

const PAGE_SIZE = 50;
const failureMessage = (error: unknown): string => orgServerFailure(error, "Activity could not be loaded.").message;

/** The newest matching events, plus older pages as they are asked for. `filter` must be memoised. */
export function useActivityFeed(client: OrgServerClient, orgId: string, filter: ActivityFilter): ActivityFeed {
  const load = useCallback((signal: AbortSignal) => client.run({ kind: "list-activity", orgId, before: null, limit: PAGE_SIZE, filter }, signal), [client, orgId, filter]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, perform } = useOrgAction();
  const [older, setOlder] = useState<OlderActivity<ListActivityResponse> | null>(null);
  if (state.status !== "ready") return { state, reload, loadOlder: null, loadingOlder: false, olderError: null };

  const first = state.value;
  const added = older?.after === first ? older : null;
  const nextBefore = added ? added.nextBefore : first.nextBefore;
  const loadOlder = nextBefore === null ? null : (): void => {
    void perform(async (signal) => {
      const page = await client.run({ kind: "list-activity", orgId, before: nextBefore, limit: PAGE_SIZE, filter }, signal);
      setOlder({ after: first, events: [...(added?.events ?? []), ...page.events], nextBefore: page.nextBefore });
    });
  };
  return { state: { status: "ready", value: [...first.events, ...(added?.events ?? [])] }, reload, loadOlder, loadingOlder: busy, olderError: error };
}
