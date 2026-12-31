import { useSyncExternalStore } from "react";
import { trialStartSeen } from "@/components/app/logic/plan/trialStartSeen";

export function useTrialStartSeen(): string | null {
  return useSyncExternalStore(trialStartSeen.subscribe, trialStartSeen.read);
}
