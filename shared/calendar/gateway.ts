import { z } from "zod";
import { calendarDaySchema, calendarRangeSchema } from "./contracts";

export const calendarChannel = "calendar:day";
export const calendarRequestSchema = calendarRangeSchema;
export const calendarReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), day: calendarDaySchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);
