import { useMemo } from "react";
import { useCalendarDay } from "@/components/app/hooks/useCalendarDay";
import { useRoutineCalendar } from "@/components/app/hooks/useRoutineCalendar";
import { calendarDayOf, calendarSpan, entriesByDay } from "@/components/app/logic/routineCalendar";
import { mergeTodayAgenda } from "@/components/app/logic/work-home/todayAgenda";

export function useTodayAgenda(workspaceId: string | null, now: number) {
  const today = calendarDayOf(new Date(now));
  const span = useMemo(() => calendarSpan("day", today), [today]);
  const { calendar, loading, error } = useRoutineCalendar(span);
  const day = useCalendarDay(workspaceId, span);
  const rows = useMemo(() => {
    const routines = (entriesByDay(calendar).get(today) ?? [])
      .filter(({ entry, routine }) => routine.routine.active && entry.status === "scheduled" && Date.parse(entry.at) >= now);
    return mergeTodayAgenda(day.status === "ready" ? day.events : [], routines, now);
  }, [calendar, day, today, now]);
  const loadingAny = loading || day.status === "loading";
  return { rows, loadingAny, error, day };
}
