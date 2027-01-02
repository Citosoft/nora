import { useCallback, useState } from "react";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import type { BotBinding, BotDefinition } from "@shared/types/bots/bots.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { editBotDraft, saveBotWithModel } from "@/state/botSettings";
import { notifyBotsChanged } from "@/state/botSettingsChanges";

/** Changes only a bot's model, for its profile. */
export function useSaveBotModel(session: RuntimeSession) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useCallback(async (bot: BotDefinition, binding: BotBinding): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await session.client.botDefinitions(saveBotWithModel(editBotDraft(bot), bot, binding));
      notifyBotsChanged(session.runtimeId);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setSaving(false); }
  }, [session]);
  return { saving, error, save };
}
