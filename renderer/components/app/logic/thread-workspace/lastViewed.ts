import type { ThreadDocument, ThreadLayout } from "@/components/app/types/thread-workspace/state.types";
import { focusThreadDocument } from "./changes";

/** Notes what the workspace being left had on screen (null for its home), whichever change moves the focus away. */
export function rememberLastViewed(previous: ThreadLayout, next: ThreadLayout): ThreadLayout {
  const left = previous.focusedWorkspaceId;
  if (!left || left === next.focusedWorkspaceId) return next;
  return { ...next, lastViewedIds: { ...next.lastViewedIds, [left]: previous.activeId } };
}

/**
 * Focuses a workspace on what it last had on screen. A direct chat opened elsewhere since then comes back with the user. A
 * workspace not viewed before, or whose last thread was closed or moved, shows its last open tab.
 */
export function focusLastViewed(layout: ThreadLayout, workspaceId: string, isDirect: (document: ThreadDocument) => boolean): ThreadLayout {
  const lastId = layout.lastViewedIds && Object.hasOwn(layout.lastViewedIds, workspaceId) ? layout.lastViewedIds[workspaceId] : undefined;
  if (lastId === null) return { ...layout, focusedWorkspaceId: workspaceId, activeId: null };
  const open = layout.openIds.flatMap((id) => layout.documents.find((entry) => entry.id === id) ?? []);
  const last = open.find((entry) => entry.id === lastId);
  if (last && last.workspaceId !== workspaceId && isDirect(last)) {
    const here = { ...last, workspaceId };
    return focusThreadDocument({ ...layout, documents: layout.documents.map((entry) => entry.id === here.id ? here : entry) }, here);
  }
  const document = last?.workspaceId === workspaceId ? last : open.filter((entry) => entry.workspaceId === workspaceId).at(-1);
  return { ...layout, focusedWorkspaceId: workspaceId, activeId: document?.id ?? null };
}
