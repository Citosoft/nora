import { useCallback, useEffect, useState } from "react";
import { organizationClient } from "@/components/app/clients/organizationClient";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import type { SharedThreadSummary } from "@shared/types/org-server/threads.types";

/** Lists shared threads the user participates in for the active organisation, updating live on thread events. */
export function useOrgSharedThreads(enabled = true) {
  const ports = useOptionalOrganizationPorts();
  const org = ports?.selected ?? ports?.orgs[0] ?? null;
  const server = org?.server ?? null;
  const orgId = org?.org.id ?? null;
  const run = ports?.run;

  const [threads, setThreads] = useState<readonly SharedThreadSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!enabled || !run || !server || !orgId) {
      setThreads([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const outcome = await run(server, { kind: "list-threads", orgId });
      if (outcome.ok) setThreads(outcome.value.threads);
    } finally {
      setLoading(false);
    }
  }, [enabled, run, server, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!enabled || !server || !orgId) return;
    return organizationClient.onEvent((envelope) => {
      if (envelope.server !== server || envelope.orgId !== orgId) return;
      if (envelope.event.type === "thread-updated" || envelope.event.type === "removed") {
        void load();
      }
    });
  }, [enabled, server, orgId, load]);

  return { org, threads, loading, refresh: load };
}
