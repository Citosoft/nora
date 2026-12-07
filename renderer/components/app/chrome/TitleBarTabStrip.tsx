import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { Tooltip } from "@/components/ui/tooltip";
import { useKeybindingLabel } from "@/components/app/hooks/useKeybindings";
import { useSessionTabOverflow } from "@/components/app/hooks/useSessionTabOverflow";
import { useTitleBarLayout } from "@/components/app/hooks/useTitleBarLayout";
import { isAgentBusyAt, nextAgentBusyDelay } from "@/components/app/logic/agentBusy";
import { SESSION_TAB_WIDTH } from "@/components/app/logic/sessionTabOverflow";
import { getWorkspaceSessionTabsToClose } from "@/components/app/logic/workspaceSessionTabContextActions";
import { getWorkspaceSessionTabId } from "@/components/app/logic/workspaceSessionTabs";
import { WorkspaceSessionTabIcon } from "@/components/app/panels/WorkspaceSessionTabIcon";
import { WorkspaceSessionTabOverflow } from "@/components/app/panels/WorkspaceSessionTabOverflow";
import { BusyIndicator } from "@/components/app/shared/BusyIndicator";
import type { TitleBarTabStripProps } from "@/components/app/types/titleBarTabStrip.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

function runCloseAction(targets: WorkspaceSessionTab[], onCloseMany: (tabs: WorkspaceSessionTab[]) => void) {
  if (!targets.length) {
    return;
  }
  onCloseMany(targets);
}

function TitleBarTabStripContent({
  tabs,
  activeTabId,
  ariaLabel,
  onSelect,
  onClose,
  onCloseMany,
  leadingAction,
  renderTabContextMenuPrefix,
  addAction,
  endActions
}: Omit<TitleBarTabStripProps, "portal">) {
  const { containerRef, leadingActionRef, addActionRef, endActionsRef, visibleTabs, overflowTabs } = useSessionTabOverflow(
    tabs,
    activeTabId,
    Boolean(leadingAction),
    Boolean(addAction),
    Boolean(endActions)
  );
  const [now, setNow] = useState(() => Date.now());
  const closeTabShortcut = useKeybindingLabel("close-active-session-tab");

  useEffect(() => {
    const agentTabs = visibleTabs.filter((tab): tab is Extract<WorkspaceSessionTab, { kind: "agent" }> => tab.kind === "agent");
    if (!agentTabs.length) {
      return;
    }

    const delay = nextAgentBusyDelay(agentTabs, now);
    if (delay === null) {
      return;
    }

    const timer = window.setTimeout(() => {
      setNow(Date.now());
    }, delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [visibleTabs, now]);

  return (
    <div ref={containerRef} aria-label={ariaLabel} className="flex h-full min-w-0 flex-1 items-center overflow-hidden">
      <div className="flex min-w-0 items-center gap-1 px-3">
        {leadingAction ? (
          <div ref={leadingActionRef} className="app-no-drag mr-1 flex shrink-0 items-center">
            {leadingAction}
          </div>
        ) : null}
        {visibleTabs.map((tab) => {
          const tabId = getWorkspaceSessionTabId(tab);
          const isActive = tabId === activeTabId;
          const isBusy =
            (tab.kind === "agent" && isAgentBusyAt(tab, now)) ||
            (tab.kind === "terminal" && tab.status === "running" && Boolean(tab.isBusy));
          const closeTabTargets = getWorkspaceSessionTabsToClose(tabs, tab, "close");
          const closeOtherTabTargets = getWorkspaceSessionTabsToClose(tabs, tab, "close-others");
          const closeRightTabTargets = getWorkspaceSessionTabsToClose(tabs, tab, "close-right");
          const closeLeftTabTargets = getWorkspaceSessionTabsToClose(tabs, tab, "close-left");

          return (
            <ContextMenu key={`${tab.kind}:${tab.id}`}>
              <ContextMenuTrigger asChild>
                <Button
                  variant="ghost"
                  style={{ width: SESSION_TAB_WIDTH }}
                  title={tab.name}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "app-no-drag h-8 min-w-0 flex-none justify-start gap-2 rounded-md border-0 px-3 text-xs",
                    isActive
                      ? "bg-foreground/[0.1] text-foreground hover:bg-foreground/[0.1]"
                      : "bg-foreground/[0.03] text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                  )}
                  onClick={() => onSelect(tab)}
                >
                  <WorkspaceSessionTabIcon tab={tab} />
                  <span className="min-w-0 flex-1 truncate text-left">{tab.name}</span>
                  {isBusy ? (
                    <BusyIndicator className="size-3.5 shrink-0" />
                  ) : (
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        tab.status === "running"
                          ? "bg-emerald-500"
                          : tab.status === "starting"
                            ? "bg-amber-500"
                            : tab.status === "error"
                              ? "bg-destructive"
                              : "bg-muted-foreground/50"
                      )}
                    />
                  )}
                  <Tooltip triggerClassName="shrink-0" content={<KeybindingTooltip label={`Close ${tab.name}`} commandId={isActive ? "close-active-session-tab" : undefined} />}>
                    <span
                      role="button"
                      tabIndex={0}
                      className="grid size-5 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-accent/70 hover:text-foreground"
                      onClick={(event) => {
                        event.stopPropagation();
                        onClose(tab);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          event.stopPropagation();
                          onClose(tab);
                        }
                      }}
                      aria-label={`Close ${tab.name}`}
                    >
                      <X className="size-3.5" />
                    </span>
                  </Tooltip>
                </Button>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-64">
                {renderTabContextMenuPrefix?.(tab)}
                <ContextMenuItem
                  disabled={closeTabTargets.length === 0}
                  onSelect={() => runCloseAction(closeTabTargets, onCloseMany)}
                >
                  Close Tab
                  <span className="ml-auto text-[10px] text-muted-foreground">{closeTabShortcut}</span>
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={closeOtherTabTargets.length === 0}
                  onSelect={() => runCloseAction(closeOtherTabTargets, onCloseMany)}
                >
                  Close Others
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={closeRightTabTargets.length === 0}
                  onSelect={() => runCloseAction(closeRightTabTargets, onCloseMany)}
                >
                  Close Tabs to the Right
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={closeLeftTabTargets.length === 0}
                  onSelect={() => runCloseAction(closeLeftTabTargets, onCloseMany)}
                >
                  Close Tabs to the Left
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          );
        })}
        <WorkspaceSessionTabOverflow tabs={overflowTabs} activeTabId={activeTabId} onSelect={onSelect} />
        {addAction ? (
          <div ref={addActionRef} className="app-no-drag flex shrink-0 items-center">
            {addAction}
          </div>
        ) : null}
      </div>
      {endActions ? (
        <div ref={endActionsRef} className="app-no-drag ml-auto flex shrink-0 items-center gap-1 pr-2">
          {endActions}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Shared horizontal tab strip portaled into the window title bar for the active mode
 * (threads, browser, terminals, documents). Empty space around the controls stays draggable.
 * When the title bar exposes a leading slot left of the content divider, `leadingAction`
 * docks there so the tabs start flush with the content column; otherwise it stays inline.
 */
export function TitleBarTabStrip({ portal = true, leadingAction, ...rest }: TitleBarTabStripProps) {
  const titleBarLayout = useTitleBarLayout();
  const titleBarTabSlot = titleBarLayout?.tabSlot ?? null;
  const titleBarLeadingSlot = titleBarLayout?.leadingSlot ?? null;
  if (!portal) {
    return <TitleBarTabStripContent {...rest} leadingAction={leadingAction} />;
  }
  if (!titleBarTabSlot) {
    return null;
  }
  const useExternalLeadingSlot = Boolean(leadingAction && titleBarLeadingSlot);
  return (
    <>
      {useExternalLeadingSlot && titleBarLeadingSlot
        ? createPortal(
            <div className="app-no-drag flex shrink-0 items-center">{leadingAction}</div>,
            titleBarLeadingSlot
          )
        : null}
      {createPortal(
        <TitleBarTabStripContent
          {...rest}
          leadingAction={useExternalLeadingSlot ? undefined : leadingAction}
        />,
        titleBarTabSlot
      )}
    </>
  );
}
