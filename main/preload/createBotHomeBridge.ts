import { botHomeChangedChannel, botHomeChannel, botHomeReplySchema } from "@shared/bots/homeGateway";
import type { BotHomeBridge, BotHomeChanged } from "@shared/ipc/types/botHomeGateway.types";
import { invokeIpc } from "./invokeIpc";
import { subscribeToIpcEvent } from "./subscribeToIpcEvent";

export function createBotHomeBridge(): BotHomeBridge {
  return {
    async request(input) {
      const reply = botHomeReplySchema.safeParse(await invokeIpc(botHomeChannel, input));
      if (!reply.success) throw new Error("Nora returned an incompatible response for bot files");
      if (!reply.data.ok) throw new Error(reply.data.message);
      const { snapshot, dailyLogContent, knowledgeContent } = reply.data;
      return { snapshot, ...(dailyLogContent !== undefined ? { dailyLogContent } : {}), ...(knowledgeContent !== undefined ? { knowledgeContent } : {}) };
    },
    onChanged: (listener) => subscribeToIpcEvent<BotHomeChanged>(botHomeChangedChannel, listener)
  };
}
