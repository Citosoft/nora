import { useCallback } from "react";
import { OrgServerError, orgServerFailure } from "@shared/org-server/clientErrors";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { PolicyChange } from "@shared/types/org-server/policies.types";
import type { OrgPolicy } from "@/types/governance.types";
import { useLoad } from "./useLoad";
import { useOrgAction } from "./useOrgAction";

const failureMessage = (error: unknown): string => orgServerFailure(error, "Governance settings could not be loaded.").message;

/**
 * The org's policy and a way to change part of it. The server replaces the policy as a whole, so each change starts
 * from the latest saved one rather than from what this page loaded, and keeps what other admins have changed since.
 */
export function useOrgPolicy(client: OrgServerClient, orgId: string): OrgPolicy {
  const load = useCallback(async (signal: AbortSignal) => (await client.run({ kind: "get-policy", orgId }, signal)).policy, [client, orgId]);
  const { state, reload } = useLoad(load, failureMessage);
  const { busy, error, setError, perform } = useOrgAction();
  const change = async (build: PolicyChange): Promise<boolean> => {
    const saved = await perform(async (signal) => {
      const input = build(await load(signal));
      if (typeof input === "string") throw new OrgServerError(null, input);
      await client.run({ kind: "update-policy", orgId, input }, signal);
    });
    if (saved) reload();
    return saved;
  };
  return { state, reload, busy, error, setError, change };
}
