import { useWorkspaceSessionPanelActions, useWorkspaceSessionPanelData } from "@/components/app/context/workspaceSessionPanelContext";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { homeFocusClient } from "@/components/app/clients/homeFocusClient";
import { buildHomeFocusList } from "@/components/app/logic/workspace-home/focus";
import { reviewSources, suggestedItems } from "@/components/app/logic/workspace-home/review";
import { useWorkspaceSidebarPorts } from "./useWorkspaceSidebarPorts";
import { useInbox } from "./useInbox";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HomeFocus, HomeFocusCommand } from "@shared/types/focus/home.types";
import type { HomeFocusInput, HomeFocusState } from "@/components/app/types/workspace-home/focus.types";

export function useHomeFocus({ rows, names, now, agenda, elsewhere }: HomeFocusInput): HomeFocusState {
  const { homeMailSources, homeTriageEnabled: enabled, homeTriageLimits: limits } = useWorkspaceSessionPanelData().appSettings.ai;
  const { onCreateWorkspaceTaskFromSelection } = useWorkspaceSessionPanelActions();
  const { forgeCredentials } = useWorkspaceSidebarPorts();
  const { taskCenterProps: { workspaceTasks, onOpenTask } } = useAppMainCenterContent();
  const { state } = useInbox();
  const local = useMemo(() => buildHomeFocusList({ rows, names, now, elsewhere }, state.snapshot.items, enabled), [rows, names, now, elsewhere, state.snapshot.items, enabled]);
  const data = useMemo(() => enabled ? reviewSources(local, workspaceTasks, agenda.rows, names) : null,
    [enabled, local, workspaceTasks, agenda.rows, names]);
  const [review, setReview] = useState<HomeFocus | null>(null);
  const [loading, setLoading] = useState(true);
  const [localHidden, setLocalHidden] = useState<ReadonlySet<string>>(() => new Set());
  const generation = useRef(0);
  const latest = useRef(data);
  useEffect(() => { latest.current = data; }, [data]);
  const refresh = useCallback(() => {
    if (!latest.current) return;
    const current = ++generation.current;
    setLoading(true);
    void homeFocusClient.read({ items: latest.current.inputs, forge: forgeCredentials }).catch((): HomeFocus => ({ status: "failed", actions: [] })).then((result) => {
      if (generation.current === current) { setReview(result); setLoading(false); }
    });
  }, [forgeCredentials]);
  const sendCommand = useCallback(async (cmd: HomeFocusCommand) => {
    await homeFocusClient.command(cmd);
    if (cmd.kind === "done" || cmd.kind === "snooze" || cmd.kind === "mute") {
      setReview((current) => {
        if (!current) return current;
        const actions = current.actions.filter((action) => action.key !== cmd.key);
        const hiddenCount = (current.hiddenCount ?? 0) + (actions.length < current.actions.length ? 1 : 0);
        const mutedCount = (current.mutedCount ?? 0) + (cmd.kind === "mute" ? 1 : 0);
        return { ...current, actions, hiddenCount, mutedCount };
      });
    } else {
      refresh();
    }
  }, [refresh]);
  const selection = JSON.stringify(homeMailSources);
  useEffect(() => { setReview(null); }, [selection]);
  const waiting = state.loading || agenda.loadingAny;
  useEffect(() => {
    if (!enabled) { setReview(null); setLoading(false); return; }
    const whenVisible = () => { if (document.visibilityState === "visible") refresh(); };
    // Give slower sources time to join the first batch without blocking on a failing calendar.
    const first = window.setTimeout(whenVisible, waiting ? 5000 : 250);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      generation.current++;
      window.clearTimeout(first);
      document.removeEventListener("visibilitychange", whenVisible);
    };
  }, [enabled, refresh, waiting, selection, limits.batchSize, limits.dailyReviews, limits.intervalMinutes]);
  useEffect(() => {
    if (!enabled || loading || !review) return;
    const delay = review.status === "limited" ? Math.max(1000, review.nextReviewAt - Date.now())
      : Math.min(30, limits.intervalMinutes) * 60_000;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible") refresh();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [enabled, loading, review, refresh, limits.intervalMinutes]);
  const items = useMemo(() => data ? suggestedItems(review, data.sources) : local, [data, review, local]);
  const visibleItems = useMemo(
    () => items.filter((item) => !localHidden.has(item.id)),
    [items, localHidden]
  );
  const hideLocal = useCallback((id: string) => {
    setLocalHidden((prev) => new Set(prev).add(id));
  }, []);
  const clearLocalHidden = useCallback(() => {
    setLocalHidden(new Set());
  }, []);
  const totalHidden = localHidden.size + (review?.hiddenCount ?? 0);
  return {
    enabled,
    limits,
    review: enabled ? review : null,
    loading: enabled && loading,
    refresh,
    sendCommand,
    items,
    visibleItems,
    totalHidden,
    hideLocal,
    clearLocalHidden,
    state,
    onOpenTask,
    createWorkspaceTask: (projectId: string, options?: { contextText?: string }) =>
      onCreateWorkspaceTaskFromSelection(projectId, options?.contextText ?? "")
  };
}
