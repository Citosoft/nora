import { z } from "zod";
import { botRoutineRequestSchema } from "@shared/bots/routines/gateway";
import { routineCalendarRangeSchema, routineCalendarSchema, routineListSchema } from "@shared/bots/routines/contracts";

/**
 * `POST /v1/bots/routines`: another desktop reads, edits and starts the routines that run on this computer, where phones use the
 * smaller per-bot route. Sent only to runtimes that list `routines.manage`. Every request but `calendar` answers with the bot's
 * routines as they are afterwards.
 */
export const computerRoutinesRequestSchema = z.discriminatedUnion("kind", [
  botRoutineRequestSchema,
  /** Every bot's routines and their runs in a range. */
  z.object({ kind: z.literal("calendar"), range: routineCalendarRangeSchema }).strict()
]);
export const computerRoutinesResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("list"), list: routineListSchema }).strict(),
  z.object({ kind: z.literal("calendar"), calendar: routineCalendarSchema }).strict()
]);
