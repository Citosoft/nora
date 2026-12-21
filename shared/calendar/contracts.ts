import { z } from "zod";

const instant = z.iso.datetime({ offset: true });

/** One calendar entry, normalised from whichever calendar service produced it. All-day events start and end at local midnight. */
export const calendarEventSchema = z.object({
  id: z.string().min(1).max(300),
  title: z.string().max(300),
  start: instant,
  end: instant,
  allDay: z.boolean(),
  location: z.string().max(300).optional(),
  /** Opens the event in its calendar. */
  link: z.url().optional(),
  /** Opens the video call, when the event has one. */
  joinUrl: z.url().optional()
}).strict();

/** What the user's connected calendar says about one stretch of time, or why it cannot say. */
export const calendarDaySchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ready"), calendarName: z.string(), events: z.array(calendarEventSchema).max(200) }).strict(),
  z.object({ status: z.literal("not-connected") }).strict(),
  z.object({ status: z.literal("needs-sign-in"), calendarName: z.string() }).strict(),
  z.object({ status: z.literal("failed"), calendarName: z.string(), message: z.string() }).strict()
]);

export const calendarRangeSchema = z.object({ workspaceId: z.string().min(1), from: instant, to: instant }).strict();
