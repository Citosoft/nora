import { waitingRequestCount } from "@/state/chatSections";
import { useConversationList } from "./useConversationList";
import { useCurrentRuntime } from "./useCurrentRuntime";
import { useRuntimeSession } from "./useRuntimeSession";

/** How many agents on the current computer are waiting for an approval or an answer. */
export function useWaitingCount(): number {
  const { runtimeId } = useCurrentRuntime();
  const lookup = useRuntimeSession(runtimeId ?? "");
  const { state } = useConversationList(lookup.status === "ready" ? lookup.session : null);
  return waitingRequestCount(state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : []);
}
