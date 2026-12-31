import type { RemoteContentReading } from "@/components/app/types/remoteWorkbench.types";
import type { ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";

/** The checkout the thread on screen works in; null for the workspace's own folder. */
export function threadCheckout({ layout, summaries, boot }: Pick<ThreadWorkspaceSnapshot, "layout" | "summaries" | "boot">): string | null {
  const document = layout.documents.find((entry) => entry.id === layout.activeId);
  const conversationId = document?.target.kind === "thread" ? document.target.conversationId : null;
  const checkout = summaries.find((entry) => entry.conversation.id === conversationId)?.conversation.workspace;
  if (!checkout || checkout.projectId !== layout.focusedWorkspaceId) return null;
  const root = boot.workspaces.find((entry) => entry.id === checkout.projectId)?.workspace.path;
  return checkout.path === root ? null : checkout.path;
}

/** Files and changes follow the thread on screen, and opening a thread puts its tools away. */
export function followThreads({ threads, workbench }: RemoteContentReading): void {
  let revision = threads.snapshot().focusRevision;
  const follow = (): void => {
    const state = threads.snapshot();
    const workspaceId = state.layout.focusedWorkspaceId;
    if (!workspaceId) return;
    if (state.focusRevision !== revision) {
      revision = state.focusRevision;
      workbench.showTool(workspaceId, null);
    }
    workbench.follow(workspaceId, threadCheckout(state));
  };
  follow();
  threads.subscribe(follow);
}
