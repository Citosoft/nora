import { useEffect, useRef } from "react";
import {
  registerActiveTabStripCommands,
  unregisterActiveTabStripCommands
} from "@/components/app/logic/activeTabStripCommands";
import { getAdjacentWorkspaceSessionTab, getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { UseActiveTabStripCommandsArgs } from "@/components/app/types/titleBarTabStrip.types";

/**
 * Registers previous/next/close tab keyboard actions for whichever mode currently owns the title bar.
 */
export function useActiveTabStripCommands({
  active,
  tabs,
  activeTabId,
  onSelect,
  onClose
}: UseActiveTabStripCommandsArgs): void {
  const ownerRef = useRef<symbol | null>(null);
  if (!ownerRef.current) {
    ownerRef.current = Symbol("title-bar-tab-strip");
  }
  const latestRef = useRef({ tabs, activeTabId, onSelect, onClose });
  latestRef.current = { tabs, activeTabId, onSelect, onClose };

  useEffect(() => {
    const owner = ownerRef.current;
    if (!owner || !active) {
      return;
    }
    registerActiveTabStripCommands(owner, {
      focusAdjacent: (direction) => {
        const current = latestRef.current;
        const next = getAdjacentWorkspaceSessionTab(current.tabs, current.activeTabId, direction);
        if (next) {
          current.onSelect(next);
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
      }
    });
    return () => {
      unregisterActiveTabStripCommands(owner);
    };
  }, [active]);
}
