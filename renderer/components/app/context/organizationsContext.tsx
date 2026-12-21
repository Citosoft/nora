import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { organizationClient } from "@/components/app/clients/organizationClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { flattenOrganizations, resolveSelectedOrg } from "@/components/app/logic/organizations/orgSelection";
import type { OrganizationPortsValue, OrganizationProviderProps, OrgRef, OrgViewRequestOutcome } from "@/components/app/types/organizations.types";
import type { OrgActionInputOf, OrgActionKind } from "@shared/types/org-server/actions.types";
import type { OrganizationEvent, OrganizationView, OrganizationViewRequest, OrgRunOutcome } from "@shared/types/org-server/gateway.types";

export const OrganizationsContext = createContext<OrganizationPortsValue | null>(null);

export function OrganizationsProvider({ openSettings, children }: OrganizationProviderProps) {
  const [view, setView] = useState<OrganizationView | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(false);
  const revisionRef = useRef(0);
  const listenersRef = useRef<Set<(event: OrganizationEvent) => void>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    let active = true;
    const startRevision = revisionRef.current;

    const unsubscribeChanged = organizationClient.onChanged((next) => {
      revisionRef.current += 1;
      if (active) {
        setView(next);
        setLoading(false);
      }
    });
    const unsubscribeEvents = organizationClient.onEvent((event) => {
      for (const listener of listenersRef.current) {
        try { listener(event); } catch { /* Listener errors stay isolated. */ }
      }
    });

    void organizationClient.request({ kind: "view" }).then(
      (next) => {
        if (active && revisionRef.current === startRevision) {
          setView(next);
          setError(null);
        }
        if (active) setLoading(false);
      },
      (cause: unknown) => {
        if (active) {
          setError(readIpcErrorMessage(cause, "Could not load organisations."));
          setLoading(false);
        }
      }
    );

    return () => {
      active = false;
      mountedRef.current = false;
      unsubscribeChanged();
      unsubscribeEvents();
    };
  }, []);

  const request = useCallback(async (input: OrganizationViewRequest): Promise<OrgViewRequestOutcome> => {
    setPending(true);
    setError(null);
    const version = revisionRef.current;
    try {
      const next = await organizationClient.request(input);
      if (mountedRef.current && revisionRef.current === version) setView(next);
      return { ok: true, view: next };
    } catch (cause) {
      const message = readIpcErrorMessage(cause, "Could not update organisations.");
      if (mountedRef.current) setError(message);
      return { ok: false, message };
    } finally {
      if (mountedRef.current) setPending(false);
    }
  }, []);

  const run = useCallback(
    <K extends OrgActionKind>(server: string, action: OrgActionInputOf<K>): Promise<OrgRunOutcome<K>> =>
      organizationClient.run(server, action),
    []
  );

  const subscribeEvents = useCallback((listener: (event: OrganizationEvent) => void): (() => void) => {
    listenersRef.current.add(listener);
    return () => { listenersRef.current.delete(listener); };
  }, []);

  const orgs = useMemo(() => flattenOrganizations(view), [view]);
  const selected = useMemo(() => resolveSelectedOrg(orgs, view?.activeOrg ?? null), [orgs, view]);
  const selectOrg = useCallback((ref: OrgRef | null): void => { void request({ kind: "select-org", org: ref }); }, [request]);

  const value = useMemo<OrganizationPortsValue>(
    () => ({
      view,
      loading,
      pending,
      error,
      orgs,
      selected,
      selectOrg,
      request,
      run,
      subscribeEvents,
      openSettings
    }),
    [view, loading, pending, error, orgs, selected, selectOrg, request, run, subscribeEvents, openSettings]
  );

  return <OrganizationsContext.Provider value={value}>{children}</OrganizationsContext.Provider>;
}
