import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { mergeActivityEvents, presentActivityEvent } from "@/components/app/logic/organizations/activityPresentation";
import { countOrgLibraryItems } from "@/components/app/logic/organizations/homeSummary";
import type { HomeOrganizationLibraryCounts, HomeOrganizationSummary } from "@/components/app/types/organizations.types";
import type { ActivityEvent } from "@shared/types/org-server/activity.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";

const HOME_ACTIVITY_LIMIT = 3;

/**
 * Loads a lightweight summary (members, shared library counts, latest activity) for the
 * user's active organisation on Global Home. Returns null when not signed in to any org.
 */
export function useHomeOrganizationSummary(): HomeOrganizationSummary | null {
  const ports = useOptionalOrganizationPorts();
  const selected = ports?.selected ?? ports?.orgs[0] ?? null;
  const server = selected?.server ?? null;
  const orgId = selected?.org.id ?? null;
  const run = ports?.run;
  const subscribeEvents = ports?.subscribeEvents;

  const [members, setMembers] = useState<readonly OrgMember[] | null>(null);
  const [libraryCounts, setLibraryCounts] = useState<HomeOrganizationLibraryCounts | null>(null);
  const [activity, setActivity] = useState<readonly ActivityEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const generationRef = useRef(0);

  const refreshLibrary = useCallback(async () => {
    if (!run || !server || !orgId) return;
    const generation = generationRef.current;
    const outcome = await run(server, { kind: "list-library", orgId }).catch(() => null);
    if (generationRef.current !== generation) return;
    if (outcome?.ok) setLibraryCounts(countOrgLibraryItems(outcome.value.items));
  }, [run, server, orgId]);

  const refresh = useCallback(async () => {
    if (!run || !server || !orgId) {
      setMembers(null);
      setLibraryCounts(null);
      setActivity([]);
      setLoading(false);
      return;
    }

    const generation = ++generationRef.current;
    setLoading(true);
    const [detailOutcome, libraryOutcome, activityOutcome] = await Promise.all([
      run(server, { kind: "org-detail", orgId }).catch(() => null),
      run(server, { kind: "list-library", orgId }).catch(() => null),
      run(server, { kind: "list-activity", orgId, before: null, limit: HOME_ACTIVITY_LIMIT }).catch(() => null)
    ]);
    if (generationRef.current !== generation) return;

    setMembers(detailOutcome?.ok ? detailOutcome.value.members : null);
    setLibraryCounts(libraryOutcome?.ok ? countOrgLibraryItems(libraryOutcome.value.items) : null);
    setActivity(activityOutcome?.ok ? activityOutcome.value.events.slice(0, HOME_ACTIVITY_LIMIT) : []);
    setLoading(false);
  }, [run, server, orgId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!subscribeEvents || !server || !orgId) return;
    return subscribeEvents((incoming) => {
      if (incoming.server !== server || incoming.orgId !== orgId) return;
      switch (incoming.event.type) {
        case "activity": {
          const nextEvent = incoming.event.event;
          setActivity((current) => mergeActivityEvents(current, [nextEvent]).slice(0, HOME_ACTIVITY_LIMIT));
          break;
        }
        case "library-changed":
          void refreshLibrary();
          break;
        case "org-changed":
          void refresh();
          break;
        case "removed":
          setMembers(null);
          setLibraryCounts(null);
          setActivity([]);
          break;
        case "hello":
        case "approval":
          break;
      }
    });
  }, [subscribeEvents, server, orgId, refresh, refreshLibrary]);

  const recentActivity = useMemo(
    () => activity.map((event) => presentActivityEvent(event, members ?? [])),
    [activity, members]
  );

  if (!ports || !selected) return null;

  return {
    selected,
    orgs: ports.orgs,
    memberCount: members ? members.length : null,
    libraryCounts,
    recentActivity,
    loading,
    selectOrg: ports.selectOrg,
    openSettings: ports.openSettings
  };
}
