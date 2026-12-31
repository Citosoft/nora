import type { BotRoutineActionRequest, RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import type { EditableResource } from "@/types/loadState.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { previewRoutineAction } from "@/state/botProfile";
import { affectsSummaries } from "@/state/eventRelevance";
import { useEditableResource } from "./useEditableResource";

/** A bot's routines, reloaded as its work starts and finishes. */
export function useBotRoutines(session: RuntimeSession | null, botId: string): EditableResource<RemoteRoutine[], BotRoutineActionRequest> {
  return useEditableResource<RemoteRoutine[], BotRoutineActionRequest>(session, {
    key: `bot-routines/${botId}`,
    load: (client) => client.botRoutines(botId),
    save: (client, request) => client.updateBotRoutine(botId, request),
    preview: previewRoutineAction,
    isAffectedBy: affectsSummaries
  });
}
