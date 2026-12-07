import { ExternalLink, Globe, LoaderCircle, X } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useLocalPorts } from "@/components/app/hooks/useLocalPorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { filterBySearchText, formatBrowserTabHost } from "@/components/app/logic/workspace-navigation/toolSidebars";
import type { WorkspaceToolSidebarBaseProps } from "@/components/app/types/toolSidebars.types";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

/** Browser mode in the main sidebar: open workspace tabs and quick previews of local dev servers. */
export function BrowserSidebar({ workspace, query, collapsed }: WorkspaceToolSidebarBaseProps) {
  const projectId = workspace.project.id;
  const { workspaceSessionPanelProps } = useAppMainCenterContent();
  const { openTool } = useWorkspaceNavigation();
  const { view, updateView } = useWorkspaceView(projectId);
  const localPorts = useLocalPorts();

  const tabs = workspaceSessionPanelProps.browserTabs.filter((tab) => tab.projectId === projectId);
  const focusedTab = workspaceSessionPanelProps.browserTab?.projectId === projectId ? workspaceSessionPanelProps.browserTab : null;
  const selectedId = focusedTab?.id ?? tabs.find((tab) => tab.id === view.browserTabId)?.id ?? tabs.at(-1)?.id ?? null;

  const selectTab = (tabId: string): void => {
    updateView({ browserTabId: tabId });
    workspaceSessionPanelProps.onFocusBrowserTab(tabId);
    openTool(projectId, "browser");
  };

  const closeTab = (tabId: string): void => {
    if (selectedId === tabId) {
      const index = tabs.findIndex((tab) => tab.id === tabId);
      const next = tabs[index + 1] ?? tabs[index - 1] ?? null;
      updateView({ browserTabId: next?.id ?? null });
      if (next) workspaceSessionPanelProps.onFocusBrowserTab(next.id);
    }
    workspaceSessionPanelProps.onCloseBrowserTab(tabId);
  };

  if (collapsed) {
    return (
      <nav aria-label="Workspace browser tabs" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-1 py-1">
        {tabs.map((tab) => {
          const active = selectedId === tab.id;
          const url = tab.history[tab.historyIndex] ?? "";
          return (
            <Tooltip key={tab.id} content={tab.title || formatBrowserTabHost(url)} side="right">
              <button
                type="button"
                aria-label={tab.title || formatBrowserTabHost(url)}
                aria-current={active ? "page" : undefined}
                onClick={() => selectTab(tab.id)}
                className={`flex size-8 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
              >
                {tab.status === "starting" ? (
                  <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
                ) : tab.faviconUrl ? (
                  <img src={tab.faviconUrl} alt="" className="size-4 rounded-sm" />
                ) : (
                  <Globe className="size-4" aria-hidden="true" />
                )}
              </button>
            </Tooltip>
          );
        })}
      </nav>
    );
  }

  const filteredTabs = filterBySearchText(tabs, query, (tab) => `${tab.title} ${tab.history[tab.historyIndex] ?? ""}`);
  const ports = filterBySearchText(
    (localPorts?.ports ?? []).filter((port) => port.projectId === projectId),
    query,
    (port) => `${port.url} ${port.terminalName}`
  );

  return (
    <nav aria-label="Workspace browser tabs" className="min-h-0 w-full flex-1 space-y-4 overflow-y-auto px-3 pb-2">
      <section aria-labelledby="browser-open-tabs-heading">
        <h3 id="browser-open-tabs-heading" className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">Open tabs</span>
          <span className="text-[9px] tabular-nums">{filteredTabs.length}</span>
        </h3>
        {filteredTabs.length > 0 ? (
          <ul className="space-y-0.5">
            {filteredTabs.map((tab) => {
              const active = selectedId === tab.id;
              const url = tab.history[tab.historyIndex] ?? "";
              const host = formatBrowserTabHost(url);
              return (
                <li
                  key={tab.id}
                  className={`group flex items-center rounded-md ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
                >
                  <button
                    type="button"
                    aria-current={active ? "page" : undefined}
                    title={url}
                    onClick={() => selectTab(tab.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {tab.status === "starting" ? (
                      <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
                    ) : tab.faviconUrl ? (
                      <img src={tab.faviconUrl} alt="" className="size-4 shrink-0 rounded-sm" />
                    ) : (
                      <Globe className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{tab.title || host}</span>
                      <span className="block truncate text-[11px] opacity-70">{host}</span>
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="mr-1 size-6 shrink-0 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                    aria-label={`Close ${tab.title || host}`}
                    onClick={() => closeTab(tab.id)}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {query.trim() ? "No matching browser tabs." : "No open browser tabs yet."}
          </p>
        )}
      </section>

      {ports.length > 0 && (
        <section aria-labelledby="browser-servers-heading">
          <h3 id="browser-servers-heading" className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">Development servers</span>
            <span className="text-[9px] tabular-nums">{ports.length}</span>
          </h3>
          <ul className="space-y-0.5">
            {ports.map((port) => (
              <li key={`${port.terminalId}:${port.port}`} className="group flex items-center rounded-md text-muted-foreground hover:bg-muted/50">
                <button
                  type="button"
                  onClick={() => {
                    localPorts?.openInAppBrowser(port);
                    openTool(projectId, "browser");
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Globe className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-foreground">{port.url}</span>
                    <span className="block truncate text-[10px] opacity-70">{port.terminalName}</span>
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mr-1 size-6 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={`Open ${port.url} externally`}
                  tooltip="Open externally"
                  onClick={() => { void noraSystemClient.openExternalUrl(port.url); }}
                >
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </nav>
  );
}
