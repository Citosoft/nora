import type { BrowserTabState } from "@/components/app/types";
import type { WorkspaceFramework } from "@shared/appTypes";

const NON_WEB_APP_FRAMEWORKS = new Set<WorkspaceFramework["id"]>(["electron"]);

const ELECTRON_COMMAND_PATTERN =
  /(?:^|[\s/:_-])(?:electron|electron-forge|electron-vite)(?:$|[\s/:_-])/i;

/**
 * Returns false when a detected local dev server URL belongs to a desktop app shell (such as
 * Electron) that opens its own native window rather than expecting a browser preview.
 */
export function shouldAutoOpenDetectedLocalUrl(options: {
  framework: WorkspaceFramework | null | undefined;
  command?: string | null;
  activeCommand?: string | null;
}): boolean {
  if (options.framework && NON_WEB_APP_FRAMEWORKS.has(options.framework.id)) {
    return false;
  }

  for (const rawCommand of [options.command, options.activeCommand]) {
    const trimmed = rawCommand?.trim();
    if (trimmed && ELECTRON_COMMAND_PATTERN.test(trimmed)) {
      return false;
    }
  }

  return true;
}

export function getCurrentBrowserUrl(tab: BrowserTabState): string {
  return tab.history[tab.historyIndex] ?? "about:blank";
}

export function getBrowserTabTitle(url: string): string {
  if (url === "about:blank") {
    return "New browser tab";
  }

  try {
    const parsed = new URL(url);
    return parsed.hostname || url;
  } catch {
    return url;
  }
}

export function normalizeBrowserUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return "about:blank";
  }

  if (trimmed === "about:blank") {
    return trimmed;
  }

  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    try {
      return new URL(trimmed).toString();
    } catch {
      return null;
    }
  }

  const isLocalHost =
    /^localhost(?::\d+)?(?:\/|$)/i.test(trimmed) ||
    /^127(?:\.\d{1,3}){3}(?::\d+)?(?:\/|$)/.test(trimmed) ||
    /^0\.0\.0\.0(?::\d+)?(?:\/|$)/.test(trimmed);
  const protocol = isLocalHost ? "http://" : "https://";

  try {
    return new URL(`${protocol}${trimmed}`).toString();
  } catch {
    return null;
  }
}

export function createBrowserTab(
  projectId: string,
  url = "about:blank",
  options?: { agentControlled?: boolean; agentTabId?: string }
): BrowserTabState {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `browser-tab-${Date.now()}`,
    projectId,
    title: getBrowserTabTitle(url),
    faviconUrl: null,
    history: [url],
    historyIndex: 0,
    status: url === "about:blank" ? "running" : "starting",
    ...(options?.agentControlled ? { agentControlled: true } : {}),
    ...(options?.agentTabId ? { agentTabId: options.agentTabId } : {})
  };
}
