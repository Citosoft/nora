import type { CalendarDay, CalendarEvent } from "@shared/types/calendar/calendar.types";
import type { RoutineCalendarDayEntry } from "@/components/app/types/routineCalendar.types";

/** One line of today's schedule: a calendar event or a routine that will run. */
export type TodayAgendaRow =
  | { kind: "event"; key: string; at: string; event: CalendarEvent; inProgress: boolean }
  | { kind: "routine"; key: string; at: string; item: RoutineCalendarDayEntry };

export type CalendarDayState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | CalendarDay;

export interface TodayAgenda {
  rows: TodayAgendaRow[];
  loadingAny: boolean;
  error: string | null;
  day: CalendarDayState;
}

export interface TodaySectionProps {
  agenda: TodayAgenda;
  onConnect: (() => void) | null;
}
