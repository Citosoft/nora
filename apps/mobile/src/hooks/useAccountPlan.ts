import { useSyncExternalStore } from "react";
import type { AccountPlan } from "@shared/types/remote-access/plan.types";
import { useRemoteAccess } from "./useRemoteAccess";

/** What the account may use, or null until the account service has said. */
export function useAccountPlan(): { plan: AccountPlan | null; refresh: () => void } {
  const { botLimits } = useRemoteAccess();
  return { plan: useSyncExternalStore(botLimits.subscribe, botLimits.getPlan, botLimits.getPlan), refresh: botLimits.refresh };
}
