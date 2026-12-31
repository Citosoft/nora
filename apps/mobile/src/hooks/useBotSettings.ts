import { useEffect } from "react";
import type { BotSettingsData } from "@/types/botSettings.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { subscribeToBotChanges } from "@/state/botSettingsChanges";
import { useSessionResource } from "./useSessionResource";

/** Every bot's full settings, which the bot list doesn't carry, and the workspaces they can belong to. */
export function useBotSettings(session: RuntimeSession | null) {
  const resource = useSessionResource<BotSettingsData>(session, async (client) => {
    const [bots, projects] = await Promise.all([client.botSettings(), client.projects()]);
    return { bots, projects };
  }, { key: "bot-settings", isAffectedBy: () => false });
  useEffect(() => session ? subscribeToBotChanges(session.runtimeId, resource.refresh) : undefined, [session, resource.refresh]);
  return resource;
}
