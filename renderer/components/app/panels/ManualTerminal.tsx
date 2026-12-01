import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useTerminalSession } from "@/components/app/hooks/useTerminalSession";
import { splitDisplayPath } from "@/components/app/logic/fileEditorPath";
import { FloatingPanelToolbar } from "@/components/app/shared/FloatingPanelToolbar";
import type { ManualTerminalProps } from "@/components/app/types/manualTerminal.types";
import { Eraser, RotateCcw } from "lucide-react";

const FLOATING_ACTION_CLASS =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** An explicit shell tool, independent of native assistant execution. */
export function ManualTerminal({ terminal }: ManualTerminalProps) {
  const { resolvedTheme, terminalThemeId, terminalFontId } = useSessionCenterPorts();
  const { containerRef, viewportRef, terminalRef, terminalThemeBackground } = useTerminalSession({
    sessionId: terminal.id,
    resetVersion: 0,
    submission: null,
    canSendInput: terminal.status === "running",
    resolvedTheme,
    terminalThemeId,
    terminalFontId,
    submitEnterMode: "carriage-return"
  });
  const cwd = terminal.currentWorkingDirectory || terminal.workspace;
  const { prefix, leaf } = splitDisplayPath(cwd);

  return (
    <section className="relative flex min-h-0 flex-1 flex-col" aria-label={`Terminal ${terminal.name}`}>
      <FloatingPanelToolbar ariaLabel="Terminal actions">
        {cwd ? (
          <>
            <div className="flex min-w-0 items-center px-2 py-1 text-xs" title={cwd}>
              {prefix ? <span className="min-w-0 max-w-[18rem] truncate text-muted-foreground">{prefix}</span> : null}
              <span className="max-w-[14rem] shrink-0 truncate font-medium">{leaf}</span>
            </div>
            <span className="h-4 w-px shrink-0 bg-border/70" aria-hidden />
          </>
        ) : null}
        <div className="inline-flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            className={FLOATING_ACTION_CLASS}
            onClick={() => {
              terminalRef.current?.clear();
              void noraTerminalClient.clearTerminal(terminal.id);
            }}
          >
            <Eraser className="size-3.5 shrink-0" aria-hidden />
            Clear
          </button>
          <button
            type="button"
            className={FLOATING_ACTION_CLASS}
            onClick={() => {
              void noraTerminalClient.restartTerminal(terminal.id);
            }}
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden />
            Restart
          </button>
        </div>
      </FloatingPanelToolbar>
      <div className="min-h-0 flex-1 overflow-hidden p-2" ref={viewportRef} style={{ backgroundColor: terminalThemeBackground }}>
        <div className="h-full min-h-0" ref={containerRef} />
      </div>
    </section>
  );
}
