import { z } from "zod";
import { ROUTINE_INSTRUCTION_MAX, ROUTINE_NAME_MAX } from "@shared/bots/routines/contracts";

/** A bot's routines and phone notifications, as its profile on a phone shows them. */
const id = z.string().min(1).max(512);
const time = z.string().min(1).max(64);

export const remoteRoutineSchema = z.object({
  id,
  name: z.string().min(1).max(ROUTINE_NAME_MAX),
  instruction: z.string().max(ROUTINE_INSTRUCTION_MAX),
  /** When it runs, in words ("Weekdays at 09:00"), so phones need no knowledge of schedules and triggers. */
  when: z.string().min(1).max(500),
  active: z.boolean(),
  /** Why Nora paused it after repeated failures; null when the user paused it. */
  autoPausedReason: z.string().max(500).nullable(),
  /** Null while paused, for event triggers, or after a one-time routine has run. */
  nextRunAt: time.nullable(),
  /** The run in progress, if any. */
  current: z.enum(["running", "needs-attention"]).nullable(),
  /** How the newest finished run ended. */
  lastRun: z.object({ status: z.enum(["succeeded", "failed", "interrupted", "cancelled"]), at: time }).strict().nullable()
}).strict();
export const botRoutinesResponseSchema = z.object({ routines: z.array(remoteRoutineSchema) }).strict();
/** Body for `POST /v1/bots/:botId/routines`; sent only to runtimes that list `bots.routines`. */
export const botRoutineActionRequestSchema = z.object({ routineId: id, action: z.enum(["pause", "resume", "run"]) }).strict();

export const botNotificationsResponseSchema = z.object({
  /** Whether this bot's threads are pushed to the user's phones. */
  enabled: z.boolean(),
  /** The computer's own "Notify my phone" setting; while off, nothing is pushed for any bot. */
  computerEnabled: z.boolean()
}).strict();
/** Body for `POST /v1/bots/:botId/notifications`; sent only to runtimes that list `bots.notifications`. */
export const botNotificationsRequestSchema = z.object({ enabled: z.boolean() }).strict();
