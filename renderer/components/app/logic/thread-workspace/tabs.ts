import type { ThreadDocument, ThreadLayout } from "@/components/app/types/thread-workspace/state.types";

/** The open tabs of the workspace on screen, in tab order. */
export function focusedThreadDocuments(layout: ThreadLayout): ThreadDocument[] {
  return layout.openIds.flatMap((id) => {
    const entry = layout.documents.find((document) => document.id === id);
    return entry?.workspaceId === layout.focusedWorkspaceId ? [entry] : [];
  });
}
