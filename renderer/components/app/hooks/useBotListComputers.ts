import { useMemo } from "react";
import { NORA_BOT_ID } from "@shared/bots/catalog";
import { botComputer, readComputerBots, THIS_COMPUTER } from "@/components/app/logic/bot-list/computerBots";
import { startingWorkspaceId } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import type { BotListView, ComputerBots } from "@/components/app/types/botList.types";
import { useChatModel } from "./useChatModel";
import { useRemoteBotsFollow } from "./useRemoteBotsFollow";
import { useRemoteRuntimes } from "./useRemoteRuntimes";
import { useRemoteThreads } from "./useRemoteThreads";
import { useThreadNavigationPorts } from "./useThreadNavigationPorts";
import { useWorkThreadVisibility } from "./useWorkThreadVisibility";

/** Every computer's bots, this one's first, kept current while the list is on screen. */
export function useBotListComputers(workspaceId: string | null, workspaces: BotListView["workspaces"]): readonly ComputerBots[] {
  const { state } = useThreadNavigationPorts();
  const { hosts } = useRemoteRuntimes();
  const remotes = useRemoteThreads();
  const { visibility } = useWorkThreadVisibility();
  const noraModel = useChatModel(workspaceId, NORA_BOT_ID);
  useRemoteBotsFollow(remotes);
  const own = useMemo(() => readComputerBots({ computer: THIS_COMPUTER, state, workspaceId, workspaces, visibility, nora: { model: noraModel } }), [state, workspaceId, workspaces, visibility, noraModel]);
  const others = useMemo(() => {
    const read = new Map(remotes.map((remote) => [remote.host.runtime.runtimeId, remote.state]));
    return hosts.map((host): ComputerBots => {
      const computer = botComputer(host);
      const remote = read.get(computer.id);
      if (!remote) return { computer, read: false, bots: [], groupChats: [] };
      return readComputerBots({ computer, state: remote, workspaceId: startingWorkspaceId(remote.boot.workspaces, remote.layout.focusedWorkspaceId), workspaces, visibility, nora: null });
    });
  }, [hosts, remotes, workspaces, visibility]);
  return useMemo(() => [own, ...others], [own, others]);
}
