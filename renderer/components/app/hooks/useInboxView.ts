import { useMemo, useState } from "react";
import { buildInboxSections, inboxViewCounts, unreadUpdateIds } from "@/components/app/logic/inbox/sections";
import { useInbox } from "./useInbox";
import { useInboxItems } from "./useInboxItems";
import { useInboxActions } from "./useInboxActions";
import { useNativeRuntimePorts } from "./useNativeRuntimePorts";
import { useThreadTime } from "./useThreadTime";
import { useThreadWorkspaceSnapshot } from "./useThreadWorkspaceSnapshot";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";
import type { InboxPageModel, InboxView } from "@/components/app/types/inbox.types";

/** Everything the Inbox page shows and does: the chosen view, scope and search, its sections, and the item actions. */
export function useInboxView(): InboxPageModel {
  const { state } = useInbox();
  const items = useInboxItems();
  const native = useNativeRuntimePorts();
  const threads = useThreadWorkspaceSnapshot(native.store);
  const navigation = useWorkspaceNavigation();
  const time = useThreadTime();
  const now = useMemo(() => new Date(time).toISOString(), [time]);
  const [query, setQuery] = useState("");
  const [workspaceOnly, setWorkspaceOnly] = useState(false);
  const view = navigation.preferences.inboxView;
  const focusedId = threads.layout.focusedWorkspaceId;
  const workspace = native.boot.workspaces.find((entry) => entry.id === focusedId) ?? null;
  const workspaceId = workspaceOnly && workspace ? workspace.id : null;
  const sections = useMemo(() => buildInboxSections(items, { view, workspaceId, query }, now), [items, view, workspaceId, query, now]);
  const counts = useMemo(() => inboxViewCounts(items, workspaceId, now), [items, workspaceId, now]);
  const { actionsFor, actionError } = useInboxActions();
  const unread = useMemo(() => unreadUpdateIds(sections), [sections]);
  return {
    view, counts, sections, now, actionsFor, query, setQuery,
    setView: (next: InboxView) => navigation.setPreferences((current) => ({ ...current, inboxView: next })),
    scope: workspace ? { workspaceName: workspace.name, workspaceOnly, setWorkspaceOnly } : null,
    loading: state.loading, error: actionError ?? state.error,
    markAllRead: unread.size ? () => {
      for (const [runtimeId, itemIds] of unread) void actionsFor(runtimeId).execute({ kind: "mark-read", itemIds: itemIds.slice(0, 500) }).catch(() => { /* Shown as the page error. */ });
    } : null
  };
}
