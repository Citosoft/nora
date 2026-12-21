import { useCallback, useEffect, useRef, useState } from "react";
import { mergeActivityEvents } from "@/components/app/logic/organizations/activityPresentation";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import type { FlattenedOrg, OrganizationDetailState } from "@/components/app/types/organizations.types";
import { roleAllows } from "@shared/org-server/roles";
import type { ActivityEvent } from "@shared/types/org-server/activity.types";
import type { LibraryItem } from "@shared/types/org-server/library.types";
import type { Invite, OrgDetail } from "@shared/types/org-server/organizations.types";

const ACTIVITY_PAGE_SIZE = 30;

/**
 * Loads and live-updates detail, invites, library and paged activity for the selected organisation.
 * Subscribes to live WebSocket events so activity, library and membership stay fresh without polling.
 */
export function useOrganizationDetail(selected: FlattenedOrg | null): OrganizationDetailState {
  const { run, subscribeEvents } = useOrganizationPorts();
  const [detail, setDetail] = useState<OrgDetail | null>(null);
  const [invites, setInvites] = useState<readonly Invite[]>([]);
  const [library, setLibrary] = useState<readonly LibraryItem[]>([]);
  const [activity, setActivity] = useState<readonly ActivityEvent[]>([]);
  const [activityNextBefore, setActivityNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMoreActivity, setLoadingMoreActivity] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const server = selected?.server ?? null;
  const orgId = selected?.org.id ?? null;
  const generationRef = useRef(0);

  const refreshInvites = useCallback(async () => {
    if (!server || !orgId) return;
    const generation = generationRef.current;
    const outcome = await run(server, { kind: "list-invites", orgId });
    if (generationRef.current !== generation) return;
    if (outcome.ok) setInvites(outcome.value.invites);
  }, [run, server, orgId]);

  const refreshLibrary = useCallback(async () => {
    if (!server || !orgId) return;
    const generation = generationRef.current;
    const outcome = await run(server, { kind: "list-library", orgId });
    if (generationRef.current !== generation) return;
    if (outcome.ok) setLibrary(outcome.value.items);
  }, [run, server, orgId]);

  const refresh = useCallback(async () => {
    if (!server || !orgId) {
      setDetail(null);
      setInvites([]);
      setLibrary([]);
      setActivity([]);
      setActivityNextBefore(null);
      setError(null);
      setLoading(false);
      return;
    }

    const generation = ++generationRef.current;
    setLoading(true);
    setError(null);

    const [detailOutcome, libraryOutcome, activityOutcome] = await Promise.all([
      run(server, { kind: "org-detail", orgId }),
      run(server, { kind: "list-library", orgId }),
      run(server, { kind: "list-activity", orgId, before: null, limit: ACTIVITY_PAGE_SIZE })
    ]);
    if (generationRef.current !== generation) return;

    if (!detailOutcome.ok) {
      setDetail(null);
      setInvites([]);
      setLibrary([]);
      setActivity([]);
      setActivityNextBefore(null);
      setError(detailOutcome.message);
      setLoading(false);
      return;
    }

    setDetail(detailOutcome.value);
    if (libraryOutcome.ok) setLibrary(libraryOutcome.value.items);
    if (activityOutcome.ok) {
      setActivity(activityOutcome.value.events);
      setActivityNextBefore(activityOutcome.value.nextBefore);
    }

    if (roleAllows(detailOutcome.value.you.role, "invites.manage")) {
      const invitesOutcome = await run(server, { kind: "list-invites", orgId });
      if (generationRef.current !== generation) return;
      setInvites(invitesOutcome.ok ? invitesOutcome.value.invites : []);
    } else {
      setInvites([]);
    }

    setLoading(false);
  }, [run, server, orgId]);

  const loadMoreActivity = useCallback(async () => {
    if (!server || !orgId || activityNextBefore === null || loadingMoreActivity) return;
    const generation = generationRef.current;
    setLoadingMoreActivity(true);
    try {
      const outcome = await run(server, { kind: "list-activity", orgId, before: activityNextBefore, limit: ACTIVITY_PAGE_SIZE });
      if (generationRef.current !== generation) return;
      if (outcome.ok) {
        setActivity((current) => mergeActivityEvents(current, outcome.value.events));
        setActivityNextBefore(outcome.value.nextBefore);
      } else {
        setError(outcome.message);
      }
    } finally {
      if (generationRef.current === generation) setLoadingMoreActivity(false);
    }
  }, [run, server, orgId, activityNextBefore, loadingMoreActivity]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!server || !orgId) return;
    return subscribeEvents((incoming) => {
      if (incoming.server !== server || incoming.orgId !== orgId) return;
      switch (incoming.event.type) {
        case "activity": {
          const nextEvent = incoming.event.event;
          setActivity((current) => mergeActivityEvents(current, [nextEvent]));
          break;
        }
        case "library-changed":
          void refreshLibrary();
          break;
        case "org-changed":
          void refresh();
          break;
        case "removed":
          setDetail(null);
          setInvites([]);
          setLibrary([]);
          setActivity([]);
          setActivityNextBefore(null);
          break;
        case "hello":
        case "approval":
          break;
      }
    });
  }, [server, orgId, subscribeEvents, refresh, refreshLibrary]);

  return {
    detail,
    invites,
    library,
    activity,
    activityNextBefore,
    loading,
    loadingMoreActivity,
    error,
    refresh,
    refreshLibrary,
    refreshInvites,
    loadMoreActivity
  };
}
