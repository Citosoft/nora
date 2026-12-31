import { isBotChatDocument } from "@/components/app/logic/directChats";
import type { ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";
import type { LeaveBotChatActions } from "@/components/app/types/thread-workspace/ports.types";

/** Swaps an open bot chat for the workspace's last open thread, or its home, so bot chats stay in the Bots view. */
export function leaveBotChat(state: ThreadWorkspaceSnapshot, { focus, showHome }: LeaveBotChatActions): void {
  const { documents, openIds, activeId, focusedWorkspaceId } = state.layout;
  const active = documents.find((entry) => entry.id === activeId);
  if (!active || !isBotChatDocument(state, active)) return;
  const thread = openIds.map((id) => documents.find((entry) => entry.id === id))
    .filter((entry) => entry !== undefined && entry.workspaceId === focusedWorkspaceId && !isBotChatDocument(state, entry)).at(-1);
  if (thread) focus(thread.id); else showHome();
}
