import { useEffect, useState } from "react";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import type { ActiveOrgMembersState } from "@/components/app/types/organizations.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";

/**
 * Loads the member roster for the user's active organisation (when signed in and in an org).
 * Safe to use outside `OrganizationsProvider`, returning an empty state.
 */
export function useActiveOrgMembers(enabled = true): ActiveOrgMembersState {
  const ports = useOptionalOrganizationPorts();
  const org = ports?.selected ?? ports?.orgs[0] ?? null;
  const server = org?.server ?? null;
  const orgId = org?.org.id ?? null;
  const run = ports?.run;
  const [members, setMembers] = useState<readonly OrgMember[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !run || !server || !orgId) {
      setMembers([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void run(server, { kind: "org-detail", orgId }).then((outcome) => {
      if (cancelled) return;
      setMembers(outcome.ok ? outcome.value.members : []);
      setLoading(false);
    }).catch(() => {
      if (cancelled) return;
      setMembers([]);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [enabled, run, server, orgId]);

  return {
    org,
    members,
    loading,
    openSettings: ports?.openSettings ?? null
  };
}
