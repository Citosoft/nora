import { useLayoutEffect, useRef } from "react";
import {
  registerActiveTabStripCommands,
  unregisterActiveTabStripCommands
} from "@/components/app/logic/activeTabStripCommands";
import { getAdjacentWorkspaceSessionTab, getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import type { UseActiveTabStripCommandsArgs } from "@/components/app/types/titleBarTabStrip.types";

/** History stays available on Home and other surfaces without an active tab strip. */
export function useActiveTabStripCommands(commands: UseActiveTabStripCommandsArgs): void {
  const latestRef = useRef(commands);
  useLayoutEffect(() => {
    latestRef.current = commands;
  }, [commands]);

  useLayoutEffect(() => {
    const owner = Symbol("title-bar-tab-strip");
    registerActiveTabStripCommands(owner, {
      focusAdjacent: (direction) => {
        const current = latestRef.current;
        if (!current.active) return;
        const next = getAdjacentWorkspaceSessionTab(current.tabs, current.activeTabId, direction);
        if (next) {
          current.onSelect(next);
        }
      },
      focusByIndex: (index) => {
        const current = latestRef.current;
        if (!current.active) return;
        const target = current.tabs[index];
        if (target) {
          current.onSelect(target);
        }
      },
      closeActive: () => {
        const current = latestRef.current;
        if (!current.active || !current.activeTabId) {
          return;
        }
        const activeTab = current.tabs.find((tab) => getWorkspaceSessionTabId(tab) === current.activeTabId);
        if (activeTab) {
          current.onClose(activeTab);
        }
      },
      navigateBack: () => latestRef.current.navigateBack?.(),
      navigateForward: () => latestRef.current.navigateForward?.(),
      reopenClosed: () => {
        if (latestRef.current.active) latestRef.current.onReopenClosed?.();
      }
    });
    return () => {
      unregisterActiveTabStripCommands(owner);
    };
  }, []);
}
