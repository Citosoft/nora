import { useMemo } from "react";
import { useCalendarDay } from "@/components/app/hooks/useCalendarDay";
import { useRoutineCalendars } from "@/components/app/hooks/useRoutineCalendars";
import { OWN_ROUTINES } from "@/components/app/hooks/useRoutineComputers";
import { calendarDayOf, calendarSpan, entriesByDay } from "@/components/app/logic/routineCalendar";
import { mergeTodayAgenda } from "@/components/app/logic/work-home/todayAgenda";

export function useTodayAgenda(workspaceId: string | null, now: number) {
  const today = calendarDayOf(new Date(now));
  const span = useMemo(() => calendarSpan("day", today), [today]);
  const { calendars } = useRoutineCalendars(span, OWN_ROUTINES);
  const day = useCalendarDay(workspaceId, span);
  const rows = useMemo(() => {
    const routines = (entriesByDay(calendars).get(today) ?? [])
      .filter(({ entry, routine }) => routine.routine.active && entry.status === "scheduled" && Date.parse(entry.at) >= now);
    return mergeTodayAgenda(day.status === "ready" ? day.events : [], routines, now);
  }, [calendars, day, today, now]);
  const loadingAny = calendars.some(({ loading }) => loading) || day.status === "loading";
  return { rows, loadingAny, error: calendars.find(({ error }) => error)?.error ?? null, day };
}
