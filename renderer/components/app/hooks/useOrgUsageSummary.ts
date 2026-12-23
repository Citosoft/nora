import { useCallback, useEffect, useState } from "react";
import { useOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { usageRange } from "@shared/org-server/usageInsights";
import type { FlattenedOrg, OrgUsageSummaryState } from "@/components/app/types/organizations.types";
import type { UsageRangeDays } from "@shared/types/org-server/usageInsights.types";

/** Loads the org's AI usage summary for the last `days` days; the server decides whether it covers everyone or only you. */
export function useOrgUsageSummary(selected: FlattenedOrg, days: UsageRangeDays): { state: OrgUsageSummaryState; reload(): void } {
  const { run } = useOrganizationPorts();
  const [state, setState] = useState<OrgUsageSummaryState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const server = selected.server;
  const orgId = selected.org.id;

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    void run(server, { kind: "usage-summary", orgId, query: usageRange(days, Date.now()) }).then((outcome) => {
      if (!current) return;
      setState(outcome.ok ? { status: "ready", summary: outcome.value } : { status: "error", message: outcome.message });
    });
    return () => { current = false; };
  }, [run, server, orgId, days, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
}
