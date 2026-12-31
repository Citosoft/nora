import { applyRoutineRequest } from "@main/bots/routines/requests";
import { computerRoutinesRequestSchema, computerRoutinesResponseSchema } from "@shared/remote-access/botRoutines";
import type { BotRoutineRequest } from "@shared/ipc/types/botRoutineGateway.types";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";

/** The routine a change is about; a new one has no ID yet, so its bot stands in. */
function targetOf(request: Exclude<BotRoutineRequest, { kind: "list" }>): string {
  return request.kind === "create" ? request.routine.botId : request.id;
}

export async function handleComputerRoutinesRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const { routines } = options;
  if (!routines) throw new RuntimeFailure("unavailable", "Update Nora on this computer to manage its routines.");
  const request = computerRoutinesRequestSchema.parse(body);
  if (request.kind === "calendar") return Response.json(computerRoutinesResponseSchema.parse({ kind: "calendar", calendar: routines.calendar(request.range) }));
  const list = request.kind === "list" ? applyRoutineRequest(routines, request)
    : await recordRemoteAction(options, identity, { action: request.kind === "run-now" ? "run-routine" : "update-routine", conversationId: null, targetId: targetOf(request) },
      () => applyRoutineRequest(routines, request));
  return Response.json(computerRoutinesResponseSchema.parse({ kind: "list", list }));
}
