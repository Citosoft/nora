import type { BotNotifications } from "@shared/types/remote-access/botProfile.types";
import type { EditableResource } from "@/types/loadState.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useEditableResource } from "./useEditableResource";

/** Whether one bot notifies the user's phones; saving `false` mutes it. */
export function useBotNotifications(session: RuntimeSession, botId: string): EditableResource<BotNotifications, boolean> {
  return useEditableResource<BotNotifications, boolean>(session, {
    key: `bot-notifications/${botId}`,
    load: (client) => client.botNotifications(botId),
    save: (client, enabled) => client.setBotNotifications(botId, enabled),
    preview: (value, enabled) => ({ ...value, enabled }),
    isAffectedBy: () => false
  });
}
