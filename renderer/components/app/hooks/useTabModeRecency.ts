import { recordTabModeRecency, TITLE_BAR_TAB_MODES } from "@/components/app/logic/titleBarTabStrip";
import type {
  ActiveTabIdsByMode,
  TabModeRecencyMap,
  TitleBarTabMode,
  UseTabModeRecencyArgs,
  UseTabModeRecencyResult
} from "@/components/app/types/titleBarTabStrip.types";
import { useCallback, useEffect, useRef } from "react";

/**
 * Tracks per-project, per-mode most-recently-active tab IDs so switching tab modes
 * can restore the tab the user was most recently using in the target mode.
 */
export function useTabModeRecency({
  projectId,
  activeMode,
  activeTabId,
  activeTabIdsByMode
}: UseTabModeRecencyArgs): UseTabModeRecencyResult {
  const recencyByProjectRef = useRef<Record<string, TabModeRecencyMap>>({});
  const previousActiveRef = useRef<{ projectId: string | null; byMode: ActiveTabIdsByMode }>({
    projectId,
    byMode: activeTabIdsByMode
  });

  const recordSelection = useCallback((mode: TitleBarTabMode, tabId: string): void => {
    if (!projectId) {
      return;
    }
    const current = recencyByProjectRef.current[projectId] ?? {};
    const next = recordTabModeRecency(current, mode, tabId);
    if (next !== current) {
      recencyByProjectRef.current[projectId] = next;
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) {
      previousActiveRef.current = { projectId: null, byMode: activeTabIdsByMode };
      return;
    }
    let history = recencyByProjectRef.current[projectId] ?? {};
    if (activeMode && activeTabId) {
      history = recordTabModeRecency(history, activeMode, activeTabId);
    }
    const previous = previousActiveRef.current;
    if (previous.projectId === projectId) {
      for (const mode of TITLE_BAR_TAB_MODES) {
        const nextId = activeTabIdsByMode[mode];
        if (nextId && nextId !== previous.byMode[mode]) {
          history = recordTabModeRecency(history, mode, nextId);
        }
      }
    }
    recencyByProjectRef.current[projectId] = history;
    previousActiveRef.current = { projectId, byMode: activeTabIdsByMode };
  }, [activeMode, activeTabId, activeTabIdsByMode, projectId]);

  const getRecentTabIds = useCallback((mode: TitleBarTabMode): readonly string[] | undefined => {
    if (!projectId) {
      return undefined;
    }
    return recencyByProjectRef.current[projectId]?.[mode];
  }, [projectId]);

  return { getRecentTabIds, recordSelection };
}
