import { useCallback, useEffect, useState } from "react";
import type { OrgPolicyConfig, PolicyChange } from "@shared/types/org-server/policies.types";
import type { FlattenedOrg, OrgGovernanceState } from "@/components/app/types/organizations.types";
import { useOrganizationPorts } from "./useOrganizationPorts";

/** The org's policy, kept current with other admins' changes, and a way to save one change to the latest version of it. */
export function useOrgGovernance({ server, org }: FlattenedOrg): OrgGovernanceState {
  const { run, subscribeEvents } = useOrganizationPorts();
  const orgId = org.id;
  const [policy, setPolicy] = useState<OrgPolicyConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    const outcome = await run(server, { kind: "get-policy", orgId });
    if (outcome.ok) setPolicy(outcome.value.policy);
    else setError(outcome.message);
  }, [run, server, orgId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => subscribeEvents((event) => {
    if (event.server === server && event.orgId === orgId && event.event.type === "policy-changed") void load();
  }), [subscribeEvents, server, orgId, load]);

  const change = async (build: PolicyChange): Promise<boolean> => {
    setSaving(true);
    setError(null);
    const fail = (message: string): false => { setError(message); return false; };
    try {
      const latest = await run(server, { kind: "get-policy", orgId });
      if (!latest.ok) return fail(latest.message);
      const input = build(latest.value.policy);
      if (typeof input === "string") return fail(input);
      const saved = await run(server, { kind: "update-policy", orgId, input });
      if (!saved.ok) return fail(saved.message);
      setPolicy(saved.value.policy);
      return true;
    } finally {
      setSaving(false);
    }
  };
  return { policy, saving, error, setError, change };
}
