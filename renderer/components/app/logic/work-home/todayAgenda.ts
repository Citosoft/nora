import type { CalendarEvent } from "@shared/types/calendar/calendar.types";
import type { RoutineCalendarDayEntry } from "@/components/app/types/routineCalendar.types";
import type { TodayAgendaRow } from "@/components/app/types/work-home/todayAgenda.types";

/** Whether the event is still to come or under way; all-day events last the whole day, and a zero-length one is over once it starts. */
function isStillRelevant(event: CalendarEvent, now: number): boolean {
  if (event.allDay) return true;
  return Date.parse(event.end) > now || Date.parse(event.start) >= now;
}

/**
 * Today's remaining calendar events and scheduled routine runs in one list: all-day events first, then everything by time.
 * Events already finished are dropped; one under way stays and is marked.
 */
export function mergeTodayAgenda(events: readonly CalendarEvent[], routines: readonly RoutineCalendarDayEntry[], now: number): TodayAgendaRow[] {
  const eventRows = events.filter((event) => isStillRelevant(event, now)).map((event): TodayAgendaRow => ({
    kind: "event", key: `event:${event.id}:${event.start}`, at: event.start, event,
    inProgress: !event.allDay && Date.parse(event.start) <= now && Date.parse(event.end) > now
  }));
  const routineRows = routines.map((item): TodayAgendaRow => ({ kind: "routine", key: `routine:${item.routine.routine.id}:${item.entry.at}`, at: item.entry.at, item }));
  const allDay = (row: TodayAgendaRow): number => (row.kind === "event" && row.event.allDay ? 0 : 1);
  return [...eventRows, ...routineRows].sort((a, b) => allDay(a) - allDay(b) || Date.parse(a.at) - Date.parse(b.at));
}
