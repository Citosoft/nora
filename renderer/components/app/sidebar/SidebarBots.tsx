import { useEffect, useRef } from "react";
import { useBotList } from "@/components/app/hooks/useBotList";
import { BotList } from "@/components/app/panels/bots/list/BotList";
import { BotListDialogs } from "@/components/app/panels/bots/list/BotListDialogs";
import type { SidebarBotsProps } from "@/components/app/types/sidebarNavigation.types";

/** Every device's bots, as the sidebar lists them. */
export function SidebarBots({ remote, workspaceId, query, collapsed, newBot, onNewBotClose }: SidebarBotsProps) {
  const { computers, view, actions, error, onViewChange, newBot: openNewBot, newGroup, dialogs } = useBotList(workspaceId, remote);
  const handled = useRef(0);
  useEffect(() => {
    // Runs once for each press of New bot, on the device chosen at that moment.
    if (handled.current === newBot) return;
    handled.current = newBot;
    if (newBot) openNewBot();
  });
  return <>
    {!collapsed && error && <p role="alert" className="px-4 pb-3 text-xs text-destructive">{error}</p>}
    <BotList computers={computers} view={view} query={query} collapsed={collapsed} actions={actions} onViewChange={onViewChange} onNewGroup={newGroup} />
    <BotListDialogs {...dialogs} onClose={() => { dialogs.onClose(); onNewBotClose(); }} />
  </>;
}
