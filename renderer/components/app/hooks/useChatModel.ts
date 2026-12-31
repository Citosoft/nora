import { useMemo } from "react";
import { isNoraChat } from "@shared/bots/noraChat";
import { configuredChatModel } from "@/components/app/logic/chatModel";
import { useNoraChatProvider } from "./useNoraChatProvider";
import { useThreadCenterPorts } from "./useThreadCenterPorts";

export function useChatModel(workspaceId: string | null, botId: string | null): string | null {
  const { state: { boot } } = useThreadCenterPorts();
  const workspace = botId && isNoraChat(botId) ? boot.workspaces.find(entry => entry.id === workspaceId)?.workspace ?? null : null;
  const { catalog } = useNoraChatProvider(workspace);
  return useMemo(() => botId ? configuredChatModel(boot, workspaceId, botId, catalog) : null, [boot, workspaceId, botId, catalog]);
}
