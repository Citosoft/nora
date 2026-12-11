import type { FollowUpSteerCheckInput } from "@/components/app/types/followUpSteering.types";

/**
 * Predicts whether submitting a follow-up right now will automatically steer (either via native in-turn
 * steering or interrupt-and-run force steering) rather than waiting in the queue.
 */
export function willSteerFollowUp({ followUp, nativeSteering, active, hasPendingRequests }: FollowUpSteerCheckInput): boolean {
  if (followUp !== "steer" || !active) return false;
  if (nativeSteering) {
    return active.state === "running" && !active.action && !hasPendingRequests;
  }
  return active.state === "starting"
    || active.state === "running"
    || active.state === "awaiting-approval"
    || active.state === "awaiting-input";
}
