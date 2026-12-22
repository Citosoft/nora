import { describeRoutineWhen } from "@shared/bots/routines/describe";
import { RoutineScheduleError } from "@shared/bots/routines/schedule";
import { botNotificationsRequestSchema, botNotificationsResponseSchema, botRoutineActionRequestSchema, botRoutinesResponseSchema } from "@shared/remote-access/botProfile";
import type { Routine, RoutineRun } from "@shared/types/bots/routines.types";
import type { BotRoutineActionRequest, RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { listRemoteBots } from "./botChats";
import { RuntimeFailure, describeRuntimeFailure } from "./failure";

function requireRemoteBot(options: RuntimeApiOptions, botId: string): void {
  if (!listRemoteBots(options.boot(), []).some((bot) => bot.id === botId)) throw new RuntimeFailure("not-found", "This bot is not available on this computer.");
}

function requireService<T>(service: T | undefined): T {
  if (!service) throw new RuntimeFailure("unavailable", "Update Nora on this computer to manage this from your phone.");
  return service;
}

/** `runs` is newest first. Records of missed occurrences are not runs, so they never count as the last one. */
function presentRoutine(routine: Routine, routines: readonly Routine[], runs: readonly RoutineRun[]): RemoteRoutine {
  let current: RemoteRoutine["current"] = null;
  let lastRun: RemoteRoutine["lastRun"] = null;
  for (const run of runs) {
    if (run.routineId !== routine.id || run.missed) continue;
    if (run.status === "queued" || run.status === "running") current ??= "running";
    else if (run.status === "needs-attention") current ??= "needs-attention";
    else lastRun ??= { status: run.status, at: run.updatedAt };
  }
  return { id: routine.id, name: routine.name, instruction: routine.instruction, active: routine.active, autoPausedReason: routine.autoPausedReason ?? null,
    when: describeRoutineWhen(routine, (id) => routines.find((entry) => entry.id === id)?.name ?? null), nextRunAt: routine.nextRunAt, current, lastRun };
}

function remoteRoutines(options: RuntimeApiOptions, botId: string): RemoteRoutine[] {
  const { routines, runs } = requireService(options.routines).list(botId);
  return routines.map((routine) => presentRoutine(routine, routines, runs));
}

export function readBotRoutines(options: RuntimeApiOptions, botId: string): Response {
  requireRemoteBot(options, botId);
  return Response.json(botRoutinesResponseSchema.parse({ routines: remoteRoutines(options, botId) }));
}

function applyRoutineAction(options: RuntimeApiOptions, botId: string, { routineId, action }: BotRoutineActionRequest): void {
  const service = requireService(options.routines);
  const routine = remoteRoutines(options, botId).find((entry) => entry.id === routineId);
  if (!routine) throw new RuntimeFailure("not-found", "This routine no longer exists.");
  if (action === "run") {
    if (routine.current) throw new RuntimeFailure("conflict", "This routine is already running.");
    service.runNow(routineId);
    return;
  }
  try { service.setActive(routineId, action === "resume"); }
  catch (error) {
    if (error instanceof RoutineScheduleError) throw new RuntimeFailure("invalid", error.message);
    throw error;
  }
}

export function applyBotRoutineAction(options: RuntimeApiOptions, botId: string, body: unknown, identity: RemoteIdentity): Response {
  const request = botRoutineActionRequestSchema.parse(body);
  const record = (outcome: "accepted" | "rejected", code: string | null): void => {
    try {
      options.record({ at: new Date(options.now()).toISOString(), action: request.action === "run" ? "run-routine" : "update-routine", conversationId: null,
        targetId: request.routineId, outcome, code, userId: identity.userId, sessionId: identity.sessionId });
    } catch { console.error("Remote activity could not be recorded."); }
  };
  try {
    requireRemoteBot(options, botId);
    applyRoutineAction(options, botId, request);
  } catch (error) {
    record("rejected", describeRuntimeFailure(error).code);
    throw error;
  }
  record("accepted", null);
  return readBotRoutines(options, botId);
}

export function readBotNotifications(options: RuntimeApiOptions, botId: string): Response {
  requireRemoteBot(options, botId);
  const { computerEnabled, muted } = requireService(options.botNotifications);
  return Response.json(botNotificationsResponseSchema.parse({ enabled: !muted.has(botId), computerEnabled: computerEnabled() }));
}

export function updateBotNotifications(options: RuntimeApiOptions, botId: string, body: unknown): Response {
  requireRemoteBot(options, botId);
  requireService(options.botNotifications).muted.set(botId, !botNotificationsRequestSchema.parse(body).enabled);
  return readBotNotifications(options, botId);
}
