import { turnActivity } from "@shared/conversations/turnActivity";
import type { ConversationHeader } from "@shared/types/conversation/queries.types";
import type { ExecutionFailure, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { BotAvatarState } from "@/components/app/types/botAvatar.types";

/** What an open bot thread's avatar shows: maps the live turn action to a distinct motion state. */
export function botConversationState(header: ConversationHeader, items: readonly TimelineItem[], failure: ExecutionFailure | null): BotAvatarState {
  if (header.conversation.archivedAt) return "settled";
  if (header.pendingRequests.length) return "waiting";
  const active = header.activeRuns[0];
  if (active) {
    const last = items.at(-1) ?? null;
    if (last?.kind === "message" && last.role === "assistant" && !last.complete && last.runId === active.id) return "speaking";
    const activity = turnActivity(active, last);
    if (activity?.kind === "searching") return "searching";
    if (activity && (activity.kind === "working" || activity.kind === "connecting" || activity.kind === "starting" || activity.kind === "stopping")) return "working";
    return "thinking";
  }
  return failure ? "failed" : "idle";
}
