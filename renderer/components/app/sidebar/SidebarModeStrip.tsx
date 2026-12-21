import { useMemo } from "react";
import { MessagesSquare, Bot, Home, Inbox, Smartphone, Unplug } from "lucide-react";
import { APPS_SECTION_ICON } from "@/components/app/constants/appsSectionIcon";
import { inboxCounts } from "@shared/inbox/projection";
import { unreadDirectMessageOutcomeIds } from "@/components/app/logic/botDirectMessageToasts";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useInbox } from "@/components/app/hooks/useInbox";
import { useOptionalSidebarHoverPreview } from "@/components/app/hooks/useSidebarHoverPreview";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import type { LucideIcon } from "lucide-react";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import { SidebarIconButton } from "@/components/app/sidebar/SidebarIconButton";
import { navigationShortcutCommand } from "@/components/app/logic/workspace-navigation/shortcuts";
import { SidebarWorkspaceTools } from "@/components/app/sidebar/SidebarWorkspaceTools";
import { SidebarUserAvatar } from "@/components/app/sidebar/SidebarUserAvatar";
import { ModelUsage } from "@/components/app/sidebar/model-usage/ModelUsage";
import { SIDEBAR_MODE_STRIP_WIDTH } from "@/components/app/constants/uiLayout";
import type { SidebarModeStripProps } from "@/components/app/types/botNavigation.types";
import type { SidebarMode } from "@/components/app/types/workspaceNavigation.types";

const MODES: readonly { mode: Exclude<SidebarMode, "mobile">; label: string; icon: LucideIcon }[] = [
  { mode: "inbox", label: "Inbox", icon: Inbox },
  { mode: "threads", label: "Threads", icon: MessagesSquare },
  { mode: "bots", label: "Bots", icon: Bot },
  { mode: "apps", label: "Apps", icon: APPS_SECTION_ICON }
];

/** Persistent navigation for the global home, the inbox, threads, bots, apps, the active workspace's tools, connections, model usage and the phone app page. */
export function SidebarModeStrip({ edge }: SidebarModeStripProps) {
  const hasActiveWorkspace = Boolean(useCanonicalAppSnapshot()?.project);
  const navigation = useWorkspaceNavigation();
  const hoverPreview = useOptionalSidebarHoverPreview();
  const mode = navigation.preferences.sidebarMode;
  const { onOpenConnectionsSettings } = useWorkspaceSidebarPorts();
  const { state } = useInbox();
  const time = useThreadTime();
  const waiting = useMemo(() => inboxCounts(state.snapshot.items, new Date(time).toISOString()).needsYou, [state.snapshot.items, time]);
  const unreadDirectMessages = useMemo(() => unreadDirectMessageOutcomeIds(state.snapshot.items).size, [state.snapshot.items]);
  return <nav aria-label="Sidebar view" style={{ width: SIDEBAR_MODE_STRIP_WIDTH }}
    onPointerEnter={(event) => { if (event.pointerType !== "touch") hoverPreview?.keepOpen(); }}
    onPointerLeave={(event) => { if (event.pointerType !== "touch") hoverPreview?.scheduleClose(); }}
    className="workspace-shell-surface workspace-chrome-surface flex h-full min-h-0 shrink-0 flex-col items-center gap-1 py-3">
    <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto">
      <SidebarIconButton label="Home" icon={Home} active={navigation.globalHomeOpen || !hasActiveWorkspace}
        onSelect={() => { hoverPreview?.clearPreview(); navigation.openGlobalHome(); }} />
      {MODES.map(({ mode: entry, label, icon }) => <SidebarIconButton key={entry} label={label} icon={icon}
        commandId={navigationShortcutCommand({ kind: "sidebar-mode", mode: entry })}
        disabled={!hasActiveWorkspace}
        disabledReason="Open a workspace first"
        active={hasActiveWorkspace && entry === mode && !navigation.route && !navigation.globalHomeOpen}
        previewing={hasActiveWorkspace && hoverPreview?.preview?.kind === "sidebar-mode" && hoverPreview.preview.mode === entry}
        badge={hasActiveWorkspace ? (entry === "inbox" ? waiting : entry === "bots" ? unreadDirectMessages : 0) : 0}
        badgeTone={entry === "bots" ? "red" : "amber"}
        badgeLabel={entry === "bots" ? "unread" : "waiting"}
        onPointerEnter={(event) => {
          if (!hasActiveWorkspace || event.pointerType === "touch") return;
          hoverPreview?.hoverTarget({ kind: "sidebar-mode", mode: entry });
        }}
        onSelect={() => {
          if (!hasActiveWorkspace) return;
          hoverPreview?.clearPreview();
          navigation.selectSidebarMode(entry);
        }} />)}
      <SidebarWorkspaceTools edge={edge} />
    </div>
    <div className="mt-auto flex flex-col items-center gap-1 pt-2"
      onPointerEnter={(event) => { if (event.pointerType !== "touch") hoverPreview?.scheduleClose(); }}>
      <SidebarIconButton label="Connections" icon={Unplug} active={false} onSelect={() => { hoverPreview?.clearPreview(); onOpenConnectionsSettings(); }} />
      <ModelUsage edge={edge} />
      <SidebarIconButton label="Mobile" icon={Smartphone} active={mode === "mobile" && !navigation.route && !navigation.globalHomeOpen} onSelect={() => { hoverPreview?.clearPreview(); navigation.selectSidebarMode("mobile"); }} />
      <SidebarUserAvatar />
    </div>
  </nav>;
}
