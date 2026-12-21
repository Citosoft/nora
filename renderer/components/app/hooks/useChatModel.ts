import { useMemo } from "react";
import { isNoraChat, noraChatModel } from "@shared/bots/noraChat";
import { defaultNativeProvider } from "@shared/conversations/modelDefaults";
import { configuredChatModel } from "@/components/app/logic/chatModel";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import { useNativeModelCatalog } from "./useNativeModelCatalog";
import { useThreadCenterPorts } from "./useThreadCenterPorts";

export function useChatModel(workspaceId: string | null, botId: string | null): string | null {
  const { state: { boot }, store: { client } } = useThreadCenterPorts();
  const workspace = botId && isNoraChat(botId) ? boot.workspaces.find(entry => entry.id === workspaceId)?.workspace : null;
  const provider = workspace ? defaultNativeProvider(boot.providers, noraChatModel(boot.personalization)) : null;
  const catalogs = useMemo(() => workspace && provider ? checkoutModelCatalog({ client, workspace }) : null, [client, workspace, provider]);
  const catalog = useNativeModelCatalog(catalogs, provider);
  return useMemo(() => botId ? configuredChatModel(boot, workspaceId, botId, catalog) : null, [boot, workspaceId, botId, catalog]);
}
