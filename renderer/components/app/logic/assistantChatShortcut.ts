import { NORA_BOT_ID } from "@shared/bots/catalog";
import { isNoraChat } from "@shared/bots/noraChat";
import type {
  AssistantChatVisibilityInput,
  AssistantChatWorkspaceSource,
  OpenAssistantChatDeps
} from "@/components/app/types/titleBarBrand.types";
import type { ThreadDocument, ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";

/**
 * Picks the workspace context for opening Nora's direct chat: the active project workspace when registered,
 * otherwise the currently focused thread workspace, falling back to the host's personal workspace.
 */
export function resolveAssistantChatWorkspaceId(
  boot: AssistantChatWorkspaceSource,
  activeProjectId: string | null,
  focusedWorkspaceId: string | null
): string | null {
  const onHost = boot.workspaces.filter((entry) => entry.workspace.environmentId === boot.environmentId);
  if (activeProjectId && onHost.some((entry) => entry.id === activeProjectId)) {
    return activeProjectId;
  }
  if (focusedWorkspaceId && onHost.some((entry) => entry.id === focusedWorkspaceId)) {
    return focusedWorkspaceId;
  }
  return onHost.find((entry) => entry.kind === "personal")?.id ?? null;
}

export function isNoraAssistantChatDocument(
  state: Pick<ThreadWorkspaceSnapshot, "layout" | "summaries">,
  document: ThreadDocument | null
): boolean {
  if (!document) {
    return false;
  }
  if (document.target.kind === "draft") {
    return Boolean(document.direct && isNoraChat(document.direct.botId));
  }
  const conversationId = document.target.conversationId;
  const summary = state.summaries.find((entry) => entry.conversation.id === conversationId);
  return Boolean(
    summary?.conversation.direct
    && !summary.conversation.direct.retiredAt
    && isNoraChat(summary.conversation.direct.botId)
  );
}

export function isAssistantChatVisible({
  threadState,
  settingsOpen,
  routeOpen,
  globalHomeOpen,
  sidebarMode
}: AssistantChatVisibilityInput): boolean {
  if (settingsOpen || routeOpen || globalHomeOpen || sidebarMode === "mobile") {
    return false;
  }
  const activeDocument = threadState.layout.activeId
    ? threadState.layout.documents.find((entry) => entry.id === threadState.layout.activeId) ?? null
    : null;
  return isNoraAssistantChatDocument(threadState, activeDocument);
}

/**
 * Opens or focuses Nora's built-in assistant chat without creating duplicates, clearing any blocking
 * tool, home overlay, mobile overlay, or settings surface.
 */
export function openOrFocusAssistantChat(deps: OpenAssistantChatDeps): string | null {
  const snapshot = deps.store.snapshot();
  const workspaceId = resolveAssistantChatWorkspaceId(
    snapshot.boot,
    deps.activeProjectId,
    snapshot.layout.focusedWorkspaceId
  );
  if (!workspaceId) {
    deps.onError?.("Nora assistant chat is not ready yet.");
    return null;
  }
  if (deps.settingsOpen) {
    deps.closeSettingsPage();
  }
  deps.closeTool();
  deps.setSidebarModeBots();
  const documentId = deps.store.openDirect(workspaceId, NORA_BOT_ID);
  if (!documentId) {
    deps.onError?.(deps.store.snapshot().error ?? "Nora assistant chat could not be opened.");
  }
  return documentId;
}
