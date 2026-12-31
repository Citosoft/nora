import { useMemo } from "react";
import { buildBotNavigation } from "@/components/app/logic/botNavigation";
import type { BotNavigationItem } from "@/components/app/types/botNavigation.types";
import { useThreadCenterPorts } from "./useThreadCenterPorts";
import { useWorkspaceBotRoster } from "./useWorkspaceBotRoster";

/** Nora and the bots of this computer's focused workspace, for asking or searching from there. */
export function useWorkspaceBots(): readonly BotNavigationItem[] {
  const { state } = useThreadCenterPorts();
  const workspace = state.boot.workspaces.find(({ id }) => id === state.layout.focusedWorkspaceId) ?? null;
  const { bots, rows, noraModel } = useWorkspaceBotRoster(state, workspace?.id ?? null);
  return useMemo(() => buildBotNavigation(bots, rows, "", workspace?.name ?? null, { noraModel }).flatMap((group) => group.items), [bots, rows, noraModel, workspace]);
}
