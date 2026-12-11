import { noraTerminalClient } from "@/components/app/clients/noraTerminalClient";
import { useLocalTerminalDock } from "@/components/app/context/localTerminalDockContext";
import { PaneVisibilityProvider } from "@/components/app/context/paneVisibilityContext";
import {
  clampFloatingTerminalWidth,
  FLOATING_TERMINAL_CLOSE_DELAY_MS,
  isFloatingTerminalBusy,
  isFloatingTerminalOpen,
  LOCAL_TERMINAL_BUSY_IDLE_MS,
  NOTCH_HOVER_OPEN_DELAY_MS,
  shouldScheduleFloatingTerminalClose
} from "@/components/app/logic/localTerminalOverlay";
import { formatTimestamp, statusVariant } from "@/components/app/logic/utils";
import { SessionTerminal } from "@/components/app/panels/SessionTerminal";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { SessionPidBadge } from "@/components/app/shared/SessionPidBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoaderCircle, Pin, PinOff, TerminalSquare, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

export function LocalTerminalDock() {
  const {
    terminal,
    resolvedTheme,
    terminalThemeId,
    terminalFontId,
    width,
    isCollapsed,
    isCreating,
    focusVersion,
    onEnsureOpen,
    onWidthChange,
    onToggleCollapsed
  } = useLocalTerminalDock();

  const isPinned = !isCollapsed;
  const [isHoverOpen, setIsHoverOpen] = useState(false);
  const [isFocusedWithin, setIsFocusedWithin] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [hasRecentOutput, setHasRecentOutput] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const busyTimerRef = useRef<number | null>(null);
  const isPointerInsideRef = useRef(false);

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearOpenTimer();
      clearCloseTimer();
    };
  }, [clearCloseTimer, clearOpenTimer]);

  const visibilityState = {
    isPinned,
    isHoverOpen,
    isFocusedWithin,
    hasInteracted,
    isResizing
  };
  const isOpen = isFloatingTerminalOpen(visibilityState);
  const canSendInput = terminal?.status === "running";
  const isBusy = isFloatingTerminalBusy({
    isCreating,
    status: terminal?.status ?? null,
    hasRecentOutput
  });
  const clampedWidth = clampFloatingTerminalWidth(width);

  useEffect(() => {
    if (!terminal || terminal.status !== "running") {
      if (busyTimerRef.current !== null) {
        window.clearTimeout(busyTimerRef.current);
        busyTimerRef.current = null;
      }
      setHasRecentOutput(false);
      return;
    }

    const unsubscribe = noraTerminalClient.onTerminalData(({ sessionId, data }) => {
      if (sessionId !== terminal.id || !data) {
        return;
      }

      setHasRecentOutput(true);
      if (busyTimerRef.current !== null) {
        window.clearTimeout(busyTimerRef.current);
      }
      busyTimerRef.current = window.setTimeout(() => {
        busyTimerRef.current = null;
        setHasRecentOutput(false);
      }, LOCAL_TERMINAL_BUSY_IDLE_MS);
    });

    return () => {
      unsubscribe();
      if (busyTimerRef.current !== null) {
        window.clearTimeout(busyTimerRef.current);
        busyTimerRef.current = null;
      }
    };
  }, [terminal?.id, terminal?.status]);

  useEffect(() => {
    if (isOpen && !terminal && !isCreating) {
      onEnsureOpen();
    }
  }, [isCreating, isOpen, onEnsureOpen, terminal]);

  const scheduleCloseIfIdle = useCallback(
    (overrides?: Partial<typeof visibilityState>) => {
      clearCloseTimer();
      const nextState = { ...visibilityState, ...overrides };
      if (!shouldScheduleFloatingTerminalClose(nextState)) {
        return;
      }

      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        if (!isPointerInsideRef.current) {
          setIsHoverOpen(false);
        }
      }, FLOATING_TERMINAL_CLOSE_DELAY_MS);
    },
    [clearCloseTimer, visibilityState]
  );

  const handleNotchPointerEnter = (): void => {
    clearCloseTimer();
    isPointerInsideRef.current = true;
    if (isOpen) {
      return;
    }

    clearOpenTimer();
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      setIsHoverOpen(true);
    }, NOTCH_HOVER_OPEN_DELAY_MS);
  };

  const handleNotchPointerLeave = (): void => {
    clearOpenTimer();
    isPointerInsideRef.current = false;
    if (isHoverOpen) {
      scheduleCloseIfIdle();
    }
  };

  const handleNotchClick = (): void => {
    clearOpenTimer();
    clearCloseTimer();
    setIsHoverOpen(false);
    if (isCollapsed) {
      onToggleCollapsed();
    }
  };

  const handlePanelPointerEnter = (): void => {
    clearOpenTimer();
    clearCloseTimer();
    isPointerInsideRef.current = true;
  };

  const handlePanelPointerLeave = (): void => {
    isPointerInsideRef.current = false;
    scheduleCloseIfIdle();
  };

  const handlePanelFocusCapture = (): void => {
    clearCloseTimer();
    setIsFocusedWithin(true);
  };

  const handlePanelBlurCapture = (event: ReactFocusEvent<HTMLDivElement>): void => {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && panelRef.current?.contains(nextTarget)) {
      return;
    }

    setIsFocusedWithin(false);
    setHasInteracted(false);
    if (!isPointerInsideRef.current) {
      scheduleCloseIfIdle({ isFocusedWithin: false, hasInteracted: false });
    }
  };

  const handleDismiss = (): void => {
    clearOpenTimer();
    clearCloseTimer();
    isPointerInsideRef.current = false;
    setIsHoverOpen(false);
    setHasInteracted(false);
    setIsFocusedWithin(false);
    if (
      document.activeElement instanceof HTMLElement &&
      panelRef.current?.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
    if (isPinned) {
      onToggleCollapsed();
    }
  };

  const handleTogglePin = (): void => {
    clearOpenTimer();
    clearCloseTimer();
    if (isPinned) {
      // Switching to auto-hide keeps the panel visible while the pointer remains inside.
      setIsHoverOpen(isPointerInsideRef.current);
      onToggleCollapsed();
      return;
    }

    setIsHoverOpen(false);
    onToggleCollapsed();
  };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!isOpen) {
      return;
    }

    event.preventDefault();
    clearCloseTimer();
    setIsResizing(true);
    const startX = event.clientX;
    const startWidth = clampedWidth;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      onWidthChange(clampFloatingTerminalWidth(startWidth - (moveEvent.clientX - startX)));
    };

    const stopResize = () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      setIsResizing(false);
      if (!isPointerInsideRef.current) {
        scheduleCloseIfIdle({ isResizing: false });
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-end overflow-hidden">
      {/* Hover-reveal notch docked flush to the right edge so it stays clear of bottom OS docks. */}
      <button
        type="button"
        aria-label={isBusy ? "Open local terminal (busy)" : "Open local terminal"}
        aria-controls="local-terminal-dock"
        aria-expanded={isOpen}
        onPointerEnter={handleNotchPointerEnter}
        onPointerLeave={handleNotchPointerLeave}
        onClick={handleNotchClick}
        className={[
          "group flex w-7 flex-col items-center justify-center gap-1.5 rounded-l-xl border border-r-0 border-border/70 bg-card/90 py-3.5 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-md transition-all duration-200 hover:border-primary/40 hover:bg-card hover:text-foreground",
          isOpen
            ? "pointer-events-none translate-x-2 opacity-0"
            : "pointer-events-auto translate-x-0 opacity-90 hover:opacity-100"
        ].join(" ")}
      >
        <TerminalSquare className="size-3 shrink-0 text-primary/80 group-hover:text-primary" aria-hidden="true" />
        <span className="[writing-mode:vertical-rl] leading-none">Terminal</span>
        {isBusy ? (
          <LoaderCircle className="size-3 shrink-0 animate-spin text-primary" aria-hidden="true" />
        ) : null}
      </button>

      {/* Right hover cushion bridges the gap between the right edge and the floating card without blocking the workspace. */}
      <div
        className={[
          "pointer-events-none absolute inset-y-0 right-0 flex max-w-full items-center py-4 transition-all duration-200 ease-out",
          isOpen
            ? "translate-x-0 opacity-100"
            : "translate-x-[calc(100%+1rem)] opacity-0"
        ].join(" ")}
      >
        <div
          className={[
            "flex h-full max-w-full items-center pr-3",
            isOpen ? "pointer-events-auto" : "pointer-events-none"
          ].join(" ")}
          onPointerEnter={handlePanelPointerEnter}
          onPointerLeave={handlePanelPointerLeave}
        >
        <div
          ref={panelRef}
          id="local-terminal-dock"
          role="region"
          aria-label="Local terminal"
          aria-hidden={!isOpen}
          inert={!isOpen ? true : undefined}
          onPointerDownCapture={() => setHasInteracted(true)}
          onKeyDownCapture={() => setHasInteracted(true)}
          onFocusCapture={handlePanelFocusCapture}
          onBlurCapture={handlePanelBlurCapture}
          className="relative flex h-full flex-row overflow-hidden rounded-xl border border-border/75 bg-card/95 shadow-2xl backdrop-blur-md"
          style={{ width: clampedWidth, maxWidth: "calc(100vw - 5rem)" }}
        >
          {/* Overlays the content's left padding so the terminal sits flush on both sides of the card. */}
          <div
            className="group absolute inset-y-0 left-0 z-10 grid w-2.5 cursor-col-resize place-items-center"
            onPointerDown={startResize}
            role="separator"
            aria-label="Resize local terminal"
            aria-orientation="vertical"
          >
            <div className="h-14 w-0.5 rounded-full bg-border/70 transition-colors group-hover:bg-primary/60" />
          </div>
          {terminal ? (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
              <div className="workspace-shell-surface flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
                  <TerminalSquare className="size-4 shrink-0 text-primary" />
                  <span className="truncate">Local Terminal</span>
                  <Badge variant="outline" className="shrink-0">{terminal.shellLabel}</Badge>
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    Updated {formatTimestamp(terminal.lastEventAt)}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {terminal.pid ? (
                    <SessionPidBadge pid={terminal.pid} />
                  ) : (
                    <Badge variant={statusVariant(terminal.status)}>{terminal.status}</Badge>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className={["size-8", isPinned ? "text-primary" : "text-muted-foreground"].join(" ")}
                    onClick={handleTogglePin}
                    tooltip={
                      <KeybindingTooltip
                        label={isPinned ? "Unpin local terminal (auto-hide)" : "Pin local terminal open"}
                        commandId="toggle-local-terminal-dock"
                      />
                    }
                    aria-label={isPinned ? "Unpin local terminal" : "Pin local terminal open"}
                    aria-pressed={isPinned}
                  >
                    {isPinned ? (
                      <PinOff className="size-3.5" aria-hidden="true" />
                    ) : (
                      <Pin className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={handleDismiss}
                    tooltip={<KeybindingTooltip label="Hide local terminal" commandId="toggle-local-terminal-dock" />}
                    aria-label="Hide local terminal"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <PaneVisibilityProvider visible={isOpen}>
                <SessionTerminal
                  sessionId={terminal.id}
                  resetVersion={0}
                  focusVersion={focusVersion}
                  submission={null}
                  canSendInput={canSendInput}
                  resolvedTheme={resolvedTheme}
                  terminalThemeId={terminalThemeId}
                  terminalFontId={terminalFontId}
                />
              </PaneVisibilityProvider>
            </div>
          ) : (
            <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center px-6">
              <div className="flex max-w-md flex-col items-center gap-3 text-center">
                <div className="grid size-11 place-items-center rounded-lg border border-border/70 bg-background text-primary">
                  <LoaderCircle className="size-5 animate-spin" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-medium text-foreground">Starting local terminal</div>
                  <div className="text-sm text-muted-foreground">
                    Opening a dedicated home-directory shell in the floating terminal panel.
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDismiss}
                  tooltip={<KeybindingTooltip label="Hide local terminal" commandId="toggle-local-terminal-dock" />}
                >
                  <X className="size-4" aria-hidden="true" />
                  Hide
                </Button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
