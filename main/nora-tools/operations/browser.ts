import type { BrowserConsoleEntry, BrowserPageInfo, BrowserSnapshotResult } from "@main/types/browser/browserCdp.types";
import type { NoraBrowserOperations } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { shellProjectOf } from "./shellProject";

function unavailable(): never {
  throw new Error("Browser control is unavailable in this environment.");
}

export function formatBrowserPageList(pages: readonly BrowserPageInfo[]): string {
  if (!pages.length) {
    return "No browser pages are open. Call browser_open with a URL to open an offscreen page, or open a Browser tab in Nora.";
  }
  return pages.map((page) => `- ${page.id} (${page.kind}): ${page.title} — ${page.url}`).join("\n");
}

export function formatBrowserSnapshot(snapshot: BrowserSnapshotResult): string {
  const header = `Page ${snapshot.page.id} (${snapshot.page.kind}): ${snapshot.page.title} — ${snapshot.page.url}\nInteractive elements: ${snapshot.elementCount}${snapshot.truncated ? " (truncated)" : ""}`;
  return `${header}\n\n${snapshot.tree}`;
}

export function formatBrowserConsole(entries: readonly BrowserConsoleEntry[]): string {
  if (!entries.length) return "No console messages recorded for this page.";
  return entries
    .map((entry) => {
      const location = entry.url ? ` (${entry.url}${entry.line ? `:${entry.line}` : ""})` : "";
      return `[${entry.level}] ${entry.text}${location}`;
    })
    .join("\n");
}

export function createBrowserOperations(options: NoraToolOperationOptions): NoraBrowserOperations {
  const service = options.browser;
  const requireService = () => {
    if (!service) unavailable();
    return service;
  };
  return {
    listPages: () => requireService().listPages(),
    open: (url, openOptions, context) => requireService().openPage(url, {
      ...openOptions,
      projectId: shellProjectOf(options, context)?.id ?? null
    }),
    navigate: (pageId, url) => requireService().navigate(pageId, url),
    snapshot: (pageId, snapshotOptions) => requireService().snapshot(pageId, snapshotOptions),
    click: (pageId, target) => requireService().click(pageId, target),
    fill: (pageId, target, value, submit) => requireService().fill(pageId, target, value, submit),
    press: (pageId, key, modifiers) => requireService().press(pageId, key, modifiers),
    evaluate: (pageId, expression) => requireService().evaluate(pageId, expression),
    screenshot: (pageId, fullPage) => requireService().screenshot(pageId, fullPage),
    consoleLogs: (pageId, limit) => requireService().consoleLogs(pageId, limit),
    pauseForUser: (pageId, reason, pauseOptions, context, signal) => requireService().pauseForUser(pageId, reason, [context.conversation.id], signal, pauseOptions),
    close: (pageId) => requireService().closePage(pageId)
  };
}
