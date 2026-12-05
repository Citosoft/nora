import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useLocalPorts } from "@/components/app/hooks/useLocalPorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import { collectRunningProjectProcesses } from "@/components/app/logic/runningProject";
import { FloatingPanelToolbar } from "@/components/app/shared/FloatingPanelToolbar";
import type { RunningProjectProcess } from "@/components/app/types/runningProject.types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { ChevronDown, Globe, RotateCcw, Square, TerminalSquare } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const FLOATING_ACTION_CLASS =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50";

/**
 * Floating control pill shown over the workspace center whenever a Nora terminal is running the
 * active project (detected via a local dev server port/URL or a project run command like `npm run dev`).
 */
export function RunningProjectFloatingToolbar() {
  const snapshot = useCanonicalAppSnapshot();
  const localPorts = useLocalPorts();
  const { openTool } = useWorkspaceNavigation();
  const activeProjectId = snapshot?.project?.id ?? "";
  const { updateView } = useWorkspaceView(activeProjectId);

  const runningProcesses = useMemo(
    () => (activeProjectId ? collectRunningProjectProcesses(snapshot?.terminals ?? []) : []),
    [activeProjectId, snapshot?.terminals]
  );

  const [selectedTerminalId, setSelectedTerminalId] = useState<string | null>(null);
  const [pendingActionByTerminalId, setPendingActionByTerminalId] = useState<Record<string, "restarting" | "stopping">>({});
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setSelectedTerminalId((current) => {
      if (current && runningProcesses.some((item) => item.terminalId === current)) {
        return current;
      }
      return runningProcesses[0]?.terminalId ?? null;
    });
  }, [runningProcesses]);

  if (!activeProjectId || runningProcesses.length === 0) {
    return null;
  }

  const activeProcess =
    runningProcesses.find((item) => item.terminalId === selectedTerminalId) ?? runningProcesses[0];
  if (!activeProcess) {
    return null;
  }

  const pendingAction = pendingActionByTerminalId[activeProcess.terminalId];
  const isRestarting = pendingAction === "restarting";
  const isStopping = pendingAction === "stopping";
  const isPending = Boolean(pendingAction);

  const focusProcessTerminal = (process: RunningProjectProcess): void => {
    updateView({ terminalId: process.terminalId });
    openTool(process.projectId, "terminals");
    void noraTerminalClient.focusTerminal(process.terminalId);
  };

  const openProcessBrowser = (process: RunningProjectProcess): void => {
    if (!process.url || process.port === null || !localPorts) {
      return;
    }
    const portEntry = localPorts.ports.find(
      (entry) => entry.terminalId === process.terminalId && entry.projectId === process.projectId
    );
    if (portEntry) {
      localPorts.openInAppBrowser(portEntry);
      openTool(process.projectId, "browser");
    }
  };

  const handleRestart = async (process: RunningProjectProcess): Promise<void> => {
    setPendingActionByTerminalId((current) => ({ ...current, [process.terminalId]: "restarting" }));
    try {
      await noraTerminalClient.restartTerminal(process.terminalId, { rerunActiveCommand: true });
    } catch {
      // Errors are surfaced through app snapshot state by the IPC layer.
    } finally {
      setPendingActionByTerminalId((current) => {
        if (!(process.terminalId in current)) return current;
        const next = { ...current };
        delete next[process.terminalId];
        return next;
      });
    }
  };

  const handleStop = async (process: RunningProjectProcess): Promise<void> => {
    setPendingActionByTerminalId((current) => ({ ...current, [process.terminalId]: "stopping" }));
    try {
      await noraTerminalClient.stopTerminal(process.terminalId);
    } catch {
      // Errors are surfaced through app snapshot state by the IPC layer.
    } finally {
      setPendingActionByTerminalId((current) => {
        if (!(process.terminalId in current)) return current;
        const next = { ...current };
        delete next[process.terminalId];
        return next;
      });
    }
  };

  const hasMultiple = runningProcesses.length > 1;
  const statusTooltip = activeProcess.url
    ? `${activeProcess.terminalName} · ${activeProcess.url}`
    : `${activeProcess.terminalName}${activeProcess.command ? ` · ${activeProcess.command}` : ""}`;

  return (
    <FloatingPanelToolbar ariaLabel="Running project controls" positionClassName="bottom-4">
      {hasMultiple ? (
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={statusTooltip}
              aria-label={`Running project: ${activeProcess.label} (${runningProcesses.length} running)`}
            >
              <span className="size-2 shrink-0 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden="true" />
              <span className="max-w-[12rem] truncate font-medium text-foreground">{activeProcess.label}</span>
              {activeProcess.port !== null ? (
                <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">:{activeProcess.port}</span>
              ) : null}
              <span className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                {runningProcesses.length}
              </span>
              <ChevronDown className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" side="top" className="w-72 space-y-1 p-1.5" aria-label="Running project terminals">
            {runningProcesses.map((process) => {
              const selected = process.terminalId === activeProcess.terminalId;
              return (
                <div
                  key={process.terminalId}
                  className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-xs ${selected ? "bg-secondary text-foreground" : "hover:bg-muted/50"}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTerminalId(process.terminalId);
                      setPickerOpen(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none"
                  >
                    <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{process.label}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {process.url ?? process.terminalName}
                      </span>
                    </span>
                  </button>
                  <Tooltip content="Open terminal" side="top">
                    <button
                      type="button"
                      className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground"
                      aria-label={`Open terminal ${process.terminalName}`}
                      onClick={() => {
                        focusProcessTerminal(process);
                        setPickerOpen(false);
                      }}
                    >
                      <TerminalSquare className="size-3.5" aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
              );
            })}
          </PopoverContent>
        </Popover>
      ) : (
        <Tooltip content={`Open terminal (${statusTooltip})`} side="top">
          <button
            type="button"
            onClick={() => focusProcessTerminal(activeProcess)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Open running terminal ${activeProcess.terminalName}`}
          >
            <span className="size-2 shrink-0 rounded-full bg-emerald-500 motion-safe:animate-pulse" aria-hidden="true" />
            <span className="max-w-[14rem] truncate font-medium text-foreground">{activeProcess.label}</span>
            {activeProcess.port !== null ? (
              <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">:{activeProcess.port}</span>
            ) : null}
          </button>
        </Tooltip>
      )}

      <span className="h-4 w-px shrink-0 bg-border/70" aria-hidden="true" />

      <div className="inline-flex shrink-0 items-center gap-0.5">
        {hasMultiple ? (
          <Tooltip content={`Open terminal ${activeProcess.terminalName}`} side="top">
            <button
              type="button"
              className={FLOATING_ACTION_CLASS}
              aria-label={`Open terminal ${activeProcess.terminalName}`}
              onClick={() => focusProcessTerminal(activeProcess)}
            >
              <TerminalSquare className="size-3.5 shrink-0" aria-hidden="true" />
            </button>
          </Tooltip>
        ) : null}
        {activeProcess.url && activeProcess.port !== null && localPorts ? (
          <Tooltip content={`Preview ${activeProcess.url}`} side="top">
            <button
              type="button"
              className={FLOATING_ACTION_CLASS}
              aria-label={`Preview ${activeProcess.url}`}
              onClick={() => openProcessBrowser(activeProcess)}
            >
              <Globe className="size-3.5 shrink-0" aria-hidden="true" />
            </button>
          </Tooltip>
        ) : null}
        <button
          type="button"
          className={FLOATING_ACTION_CLASS}
          disabled={isPending}
          onClick={() => {
            void handleRestart(activeProcess);
          }}
        >
          <RotateCcw className={`size-3.5 shrink-0 ${isRestarting ? "animate-spin" : ""}`} aria-hidden="true" />
          Restart
        </button>
        <button
          type="button"
          className={`${FLOATING_ACTION_CLASS} hover:text-destructive`}
          disabled={isPending}
          onClick={() => {
            void handleStop(activeProcess);
          }}
        >
          <Square className="size-3 shrink-0 fill-current" aria-hidden="true" />
          {isStopping ? "Stopping…" : "Stop"}
        </button>
      </div>
    </FloatingPanelToolbar>
  );
}
