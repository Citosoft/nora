import type { BotRoutineRequest } from "@shared/ipc/types/botRoutineGateway.types";
import type { RoutineList } from "@shared/types/bots/routines.types";
import type { RoutineRequests } from "@main/types/bots/routines.types";
import { RoutineRequestError } from "./errors";

/** Applies a request from this window or another computer, and answers with the bot's routines afterwards. */
export function applyRoutineRequest(routines: RoutineRequests, request: BotRoutineRequest): RoutineList {
  /** A routine is changed only through the bot that owns it. */
  const owned = (botId: string, id: string): string => {
    if (!routines.list(botId).routines.some((routine) => routine.id === id)) throw new RoutineRequestError("This routine no longer exists.");
    return id;
  };
  switch (request.kind) {
    case "list": return routines.list(request.botId);
    case "create": routines.create(request.routine); return routines.list(request.routine.botId);
    case "update": routines.update(owned(request.botId, request.id), request.routine); break;
    case "set-active": routines.setActive(owned(request.botId, request.id), request.active); break;
    case "remove": routines.remove(owned(request.botId, request.id)); break;
    case "run-now": routines.runNow(owned(request.botId, request.id)); break;
  }
  return routines.list(request.botId);
}
