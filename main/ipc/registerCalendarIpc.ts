import { calendarChannel, calendarReplySchema, calendarRequestSchema } from "@shared/calendar/gateway";
import type { CalendarIpcDeps } from "@main/types/calendar/calendar.types";

/** The window reads the connected calendar's events for a time range here; the calendar service in main talks to the connector. */
export function registerCalendarIpc(deps: CalendarIpcDeps): () => void {
  deps.ipc.handle(calendarChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot read the calendar" };
    const parsed = calendarRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "This calendar range is not valid" };
    try { return calendarReplySchema.parse({ ok: true, day: await deps.calendar.day(parsed.data) }); }
    catch (error) { return { ok: false, message: error instanceof Error && error.message ? error.message : "The calendar could not be read" }; }
  });
  return () => { deps.ipc.removeHandler(calendarChannel); };
}
