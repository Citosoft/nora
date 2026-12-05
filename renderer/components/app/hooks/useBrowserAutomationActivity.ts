import { useEffect, useState, type RefObject } from "react";
import { computerUseClient } from "@/components/app/clients/computerUseClient";
import type { BrowserAutomationActivityEvent } from "@shared/ipc/types/computerUseGateway.types";

type WebviewWithId = HTMLWebViewElement & {
  getWebContentsId?: () => number;
};

/**
 * Tracks whether an agent is actively controlling the `<webview>` mounted in this Browser tab.
 */
export function useBrowserAutomationActivity(
  webviewRef: RefObject<HTMLWebViewElement | null>
): BrowserAutomationActivityEvent | null {
  const [activityById, setActivityById] = useState<Record<number, BrowserAutomationActivityEvent>>({});

  useEffect(() => {
    return computerUseClient.onBrowserActivity((event) => {
      setActivityById((current) => {
        if (!event.active) {
          if (!(event.webContentsId in current)) return current;
          const next = { ...current };
          delete next[event.webContentsId];
          return next;
        }
        return { ...current, [event.webContentsId]: event };
      });
    });
  }, []);

  const webview = webviewRef.current as WebviewWithId | null;
  let webContentsId: number | null = null;
  try {
    webContentsId = webview?.getWebContentsId?.() ?? null;
  } catch {
    webContentsId = null;
  }

  if (webContentsId !== null && activityById[webContentsId]?.active) {
    return activityById[webContentsId] ?? null;
  }
  return null;
}
