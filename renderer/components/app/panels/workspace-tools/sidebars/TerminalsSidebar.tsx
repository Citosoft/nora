import { useState } from "react";
import { ExternalLink, Globe, Layers, Pencil, SlidersHorizontal, TerminalSquare, Wrench, X } from "lucide-react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useWorkspaceSidebarActions, useWorkspaceSidebarRuntime } from "@/components/app/context/workspaceSidebarContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useLocalPorts } from "@/components/app/hooks/useLocalPorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { createTerminalPresetPayload, isRunnableTerminalPreset, resolveTerminalPresetShell } from "@/components/app/logic/terminalPresets";
import { createQuickTerminalDialogDefaults } from "@/components/app/logic/terminalQuickLaunch";
import { resolvePreferredTerminalShellId } from "@/components/app/logic/terminalShellPreferences";
import { filterBySearchText } from "@/components/app/logic/workspace-navigation/toolSidebars";
import { TerminalRenameDialog } from "@/components/app/panels/workspace-tools/TerminalRenameDialog";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { WorkspaceToolSidebarBaseProps } from "@/components/app/types/toolSidebars.types";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import type { TerminalPreset } from "@shared/appTypes";

/** Terminals mode in the main sidebar: active shells, detected dev servers, and presets. */
export function TerminalsSidebar({ workspace, query, collapsed }: WorkspaceToolSidebarBaseProps) {
  const projectId = workspace.project.id;
  const snapshot = useCanonicalAppSnapshot();
  const actions = useWorkspaceSidebarActions();
  const { terminalPresets, terminalQuickLaunchDefaults } = useWorkspaceSidebarRuntime();
  const { openTool } = useWorkspaceNavigation();
  const { view, updateView } = useWorkspaceView(projectId);
  const localPorts = useLocalPorts();
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const terminals = workspace.terminals;
  const selectedId = terminals.find((entry) => entry.id === view.terminalId)?.id ?? terminals.at(-1)?.id ?? null;

  if (collapsed) {
    return (
      <nav aria-label="Workspace terminals" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-1 py-1">
        {terminals.map((terminal) => {
          const active = selectedId === terminal.id;
          return (
            <Tooltip key={terminal.id} content={terminal.name} side="right">
              <button
                type="button"
                aria-label={terminal.name}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  updateView({ terminalId: terminal.id });
                  openTool(projectId, "terminals");
                }}
                className={`relative flex size-8 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
              >
                {terminal.detectedAgent ? (
                  <AgentToolIcon
                    toolId={terminal.detectedAgent.toolId}
                    label={terminal.detectedAgent.label}
                    className="size-4"
                  />
                ) : (
                  <TerminalSquare className="size-4" aria-hidden="true" />
                )}
                {terminal.status === "running" && terminal.isBusy && (
                  <span className="absolute right-1 top-1 size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                )}
              </button>
            </Tooltip>
          );
        })}
      </nav>
    );
  }

  const terminalShells = snapshot?.terminalShells ?? [];
  const preferredShellId = resolvePreferredTerminalShellId(terminalShells);
  const filteredTerminals = filterBySearchText(
    terminals,
    query,
    (entry) => `${entry.name} ${entry.shellLabel} ${entry.branch ?? ""}`
  );
  const ports = filterBySearchText(
    (localPorts?.ports ?? []).filter((port) => port.projectId === projectId),
    query,
    (port) => `${port.url} ${port.terminalName}`
  );
  const workspacePresets = filterBySearchText(
    (workspace.project.workspaceTerminalPresets ?? []).filter(isRunnableTerminalPreset),
    query,
    (preset) => `${preset.name} ${preset.commands.join(" ")}`
  );
  const globalPresets = filterBySearchText(
    terminalPresets.filter(isRunnableTerminalPreset),
    query,
    (preset) => `${preset.name} ${preset.commands.join(" ")}`
  );
  const presets: TerminalPreset[] = [...workspacePresets, ...globalPresets];
  const renamingTerminal = renamingId ? terminals.find((entry) => entry.id === renamingId) ?? null : null;

  const launchPreset = (preset: TerminalPreset): void => {
    const shell = resolveTerminalPresetShell(preset, terminalShells, preferredShellId);
    if (shell) actions.onLaunchWorkspaceTerminal(projectId, createTerminalPresetPayload(preset, shell));
  };

  const closeTerminal = (terminalId: string): void => {
    if (selectedId === terminalId) {
      const index = terminals.findIndex((entry) => entry.id === terminalId);
      const next = terminals[index + 1] ?? terminals[index - 1] ?? null;
      updateView({ terminalId: next?.id ?? null });
    }
    void actions.onDestroyTerminal(terminalId);
  };

  return (
    <nav aria-label="Workspace terminals" className="min-h-0 w-full flex-1 space-y-4 overflow-y-auto px-3 pb-2">
      <section aria-labelledby="terminals-open-heading">
        <h3 id="terminals-open-heading" className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">Open terminals</span>
          <span className="text-[9px] tabular-nums">{filteredTerminals.length}</span>
        </h3>
        {filteredTerminals.length > 0 ? (
          <ul className="space-y-0.5">
            {filteredTerminals.map((terminal) => {
              const active = selectedId === terminal.id;
              const statusClass = terminal.status === "running" && terminal.isBusy
                ? "bg-amber-500 motion-safe:animate-pulse"
                : terminal.status === "running"
                  ? "bg-emerald-500"
                  : "bg-muted-foreground/40";
              return (
                <li
                  key={terminal.id}
                  className={`group relative flex items-center rounded-md ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
                >
                  <button
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                  updateView({ terminalId: terminal.id });
                  openTool(projectId, "terminals");
                }}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {terminal.detectedAgent ? (
                      <AgentToolIcon
                        toolId={terminal.detectedAgent.toolId}
                        label={terminal.detectedAgent.label}
                        className="size-4"
                      />
                    ) : (
                      <TerminalSquare className="size-4 shrink-0 opacity-80" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{terminal.name}</span>
                      <span className="block truncate text-[11px] opacity-70">
                        {terminal.detectedAgent?.label || terminal.branch || terminal.shellLabel}
                      </span>
                    </span>
                    <span
                      className={`size-2 shrink-0 rounded-full transition-opacity group-hover:opacity-0 group-focus-within:opacity-0 ${statusClass}`}
                      aria-hidden="true"
                    />
                  </button>
                  <div className="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label={`Rename ${terminal.name}`}
                      onClick={() => setRenamingId(terminal.id)}
                    >
                      <Pencil className="size-3" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
                      aria-label={`Close ${terminal.name}`}
                      onClick={() => closeTerminal(terminal.id)}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            {query.trim() ? "No matching terminals." : "No open terminals yet."}
          </p>
        )}
      </section>

      {ports.length > 0 && (
        <section aria-labelledby="terminals-servers-heading">
          <h3 id="terminals-servers-heading" className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">Development servers</span>
            <span className="text-[9px] tabular-nums">{ports.length}</span>
          </h3>
          <ul className="space-y-0.5">
            {ports.map((port) => (
              <li key={`${port.terminalId}:${port.port}`} className="group flex items-center rounded-md text-muted-foreground hover:bg-muted/50">
                <button
                  type="button"
                  onClick={() => {
                    updateView({ terminalId: port.terminalId });
                    localPorts?.openTerminal(port);
                    openTool(projectId, "terminals");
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
                  className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={`Preview ${port.url} in browser`}
                  tooltip="Preview in browser"
                  onClick={() => {
                    localPorts?.openInAppBrowser(port);
                    openTool(projectId, "browser");
                  }}
                >
                  <Globe className="size-3.5" aria-hidden="true" />
                </Button>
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

      {presets.length > 0 && (
        <section aria-labelledby="terminals-presets-heading">
          <h3 id="terminals-presets-heading" className="px-2 pb-1 text-[10px] font-medium text-muted-foreground">Presets</h3>
          <ul className="space-y-0.5">
            {presets.map((preset) => (
              <li key={preset.id}>
                <button
                  type="button"
                  onClick={() => launchPreset(preset)}
                  className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Layers className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{preset.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!query.trim() && (
        <div className="space-y-0.5 border-t border-border/60 pt-2">
          <button
            type="button"
            onClick={() => actions.onOpenCreateTerminal(createQuickTerminalDialogDefaults(preferredShellId, terminalQuickLaunchDefaults))}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Custom terminal…</span>
          </button>
          <button
            type="button"
            onClick={() => actions.onOpenWorkspaceTerminalPresets(projectId)}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Wrench className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Presets &amp; setup scripts…</span>
          </button>
        </div>
      )}

      <TerminalRenameDialog
        terminal={renamingTerminal}
        onClose={() => setRenamingId(null)}
        onRename={actions.onRenameTerminal}
      />
    </nav>
  );
}
