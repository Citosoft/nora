import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { useKeybinding, useKeybindingLabel } from "@/components/app/hooks/useKeybindings";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useTerminalSession } from "@/components/app/hooks/useTerminalSession";
import { splitDisplayPath } from "@/components/app/logic/fileEditorPath";
import { keybindingMatchesEvent } from "@/components/app/logic/keybindings/keybindingMatching";
import { FloatingPanelToolbar } from "@/components/app/shared/FloatingPanelToolbar";
import type { ManualTerminalProps } from "@/components/app/types/manualTerminal.types";
import { cn } from "@/lib/utils";
import { Columns2, Eraser, RotateCcw, Rows2, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";

const FLOATING_ACTION_CLASS =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** An explicit shell tool, independent of native assistant execution. */
export function ManualTerminal({ terminal, onSplit, onClosePane, isActivePane, onFocusPane }: ManualTerminalProps) {
  const { resolvedTheme, terminalThemeId, terminalFontId } = useSessionCenterPorts();
  const [resetVersion, setResetVersion] = useState(0);
  const splitRightBinding = useKeybinding("split-terminal-right");
  const splitDownBinding = useKeybinding("split-terminal-down");
  const closePaneBinding = useKeybinding("close-terminal-pane");
  const splitRightLabel = useKeybindingLabel("split-terminal-right");
  const splitDownLabel = useKeybindingLabel("split-terminal-down");
  const closePaneLabel = useKeybindingLabel("close-terminal-pane");
  const { containerRef, viewportRef, terminalRef, terminalThemeBackground } = useTerminalSession({
    sessionId: terminal.id,
    resetVersion,
    submission: null,
    canSendInput: terminal.status === "running",
    resolvedTheme,
    terminalThemeId,
    terminalFontId,
    submitEnterMode: "carriage-return"
  });
  const cwd = terminal.currentWorkingDirectory || terminal.workspace;
  const { prefix, leaf } = splitDisplayPath(cwd);

  const handleKeyDownCapture = (event: KeyboardEvent<HTMLElement>): void => {
    if (onSplit && keybindingMatchesEvent(splitRightBinding, event.nativeEvent)) {
      event.preventDefault();
      event.stopPropagation();
      onSplit("horizontal");
      return;
    }
    if (onSplit && keybindingMatchesEvent(splitDownBinding, event.nativeEvent)) {
      event.preventDefault();
      event.stopPropagation();
      onSplit("vertical");
      return;
    }
    if (onClosePane && keybindingMatchesEvent(closePaneBinding, event.nativeEvent)) {
      event.preventDefault();
      event.stopPropagation();
      onClosePane();
    }
  };

  return (
    <section
      className={cn(
        "relative flex min-h-0 min-w-0 flex-1 flex-col",
        isActivePane && "ring-1 ring-inset ring-primary/40"
      )}
      aria-label={`Terminal ${terminal.name}`}
      onMouseDownCapture={onFocusPane}
      onFocusCapture={onFocusPane}
      onKeyDownCapture={handleKeyDownCapture}
    >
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
          {onSplit && (
            <>
              <button
                type="button"
                className={FLOATING_ACTION_CLASS}
                aria-label="Split terminal right"
                title={splitRightLabel ? `Split right (${splitRightLabel})` : "Split right"}
                onClick={() => onSplit("horizontal")}
              >
                <Columns2 className="size-3.5 shrink-0" aria-hidden />
              </button>
              <button
                type="button"
                className={FLOATING_ACTION_CLASS}
                aria-label="Split terminal down"
                title={splitDownLabel ? `Split down (${splitDownLabel})` : "Split down"}
                onClick={() => onSplit("vertical")}
              >
                <Rows2 className="size-3.5 shrink-0" aria-hidden />
              </button>
              <span className="mx-0.5 h-4 w-px shrink-0 bg-border/70" aria-hidden />
            </>
          )}
          <button
            type="button"
            className={FLOATING_ACTION_CLASS}
            onClick={() => {
              terminalRef.current?.reset();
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
              void noraTerminalClient.restartTerminal(terminal.id).then(() => {
                setResetVersion((version) => version + 1);
              });
            }}
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden />
            Restart
          </button>
          {onClosePane && (
            <button
              type="button"
              className={FLOATING_ACTION_CLASS}
              aria-label="Close terminal pane"
              title={closePaneLabel ? `Close pane (${closePaneLabel})` : "Close pane"}
              onClick={onClosePane}
            >
              <X className="size-3.5 shrink-0" aria-hidden />
            </button>
          )}
        </div>
      </FloatingPanelToolbar>
      <div ref={containerRef} className="flex min-h-0 flex-1 flex-col overflow-hidden p-2" style={{ backgroundColor: terminalThemeBackground }}>
        <div ref={viewportRef} className="min-h-0 w-full flex-1 overflow-hidden" />
      </div>
    </section>
  );
}
