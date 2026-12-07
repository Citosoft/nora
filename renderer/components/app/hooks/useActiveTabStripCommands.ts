import { useEffect, useRef } from "react";
import {
  registerActiveTabStripCommands,
  unregisterActiveTabStripCommands
} from "@/components/app/logic/activeTabStripCommands";
import {
  EMPTY_TAB_NAVIGATION_HISTORY,
  recordTabVisit,
  stepTabHistoryBack,
  stepTabHistoryForward
} from "@/components/app/logic/tabNavigationHistory";
import { getAdjacentWorkspaceSessionTab, getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { TabNavigationHistoryState } from "@/components/app/types/tabNavigationHistory.types";
import type { UseActiveTabStripCommandsArgs } from "@/components/app/types/titleBarTabStrip.types";

/**
 * Registers previous/next/close/jump/history/reopen tab keyboard actions for whichever mode owns the title bar.
 */
export function useActiveTabStripCommands({
  active,
  tabs,
  activeTabId,
  onSelect,
  onClose,
  onReopenClosed
}: UseActiveTabStripCommandsArgs): void {
  const ownerRef = useRef<symbol | null>(null);
  if (!ownerRef.current) {
    ownerRef.current = Symbol("title-bar-tab-strip");
  }
  const historyRef = useRef<TabNavigationHistoryState>(EMPTY_TAB_NAVIGATION_HISTORY);
  const steppingHistoryRef = useRef(false);
  const latestRef = useRef({ tabs, activeTabId, onSelect, onClose, onReopenClosed });
  latestRef.current = { tabs, activeTabId, onSelect, onClose, onReopenClosed };

  useEffect(() => {
    if (!active || !activeTabId) return;
    if (steppingHistoryRef.current) {
      steppingHistoryRef.current = false;
      return;
    }
    historyRef.current = recordTabVisit(historyRef.current, activeTabId);
  }, [active, activeTabId]);

  useEffect(() => {
    const owner = ownerRef.current;
    if (!owner || !active) {
      return;
    }
    const navigateHistory = (direction: "back" | "forward"): void => {
      const current = latestRef.current;
      const liveTabIds = new Set(current.tabs.map((tab) => getWorkspaceSessionTabId(tab)));
      const result = direction === "back"
        ? stepTabHistoryBack(historyRef.current, liveTabIds)
        : stepTabHistoryForward(historyRef.current, liveTabIds);
      historyRef.current = result.state;
      if (!result.targetId) return;
      const targetTab = current.tabs.find((tab) => getWorkspaceSessionTabId(tab) === result.targetId);
      if (!targetTab) return;
      steppingHistoryRef.current = true;
      current.onSelect(targetTab);
    };
    registerActiveTabStripCommands(owner, {
      focusAdjacent: (direction) => {
        const current = latestRef.current;
        const next = getAdjacentWorkspaceSessionTab(current.tabs, current.activeTabId, direction);
        if (next) {
          current.onSelect(next);
        }
      },
      focusByIndex: (index) => {
        const current = latestRef.current;
        const target = current.tabs[index];
        if (target) {
          current.onSelect(target);
        }
      },
      closeActive: () => {
        const current = latestRef.current;
        if (!current.activeTabId) {
          return;
        }
        const activeTab = current.tabs.find((tab) => getWorkspaceSessionTabId(tab) === current.activeTabId);
        if (activeTab) {
          current.onClose(activeTab);
        }
      },
      navigateBack: () => navigateHistory("back"),
      navigateForward: () => navigateHistory("forward"),
      reopenClosed: () => {
        latestRef.current.onReopenClosed?.();
      }
    });
    return () => {
      unregisterActiveTabStripCommands(owner);
    };
  }, [active]);
}
