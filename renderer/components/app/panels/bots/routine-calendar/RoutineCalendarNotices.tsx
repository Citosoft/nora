import type { RoutineCalendarNoticesProps } from "@/components/app/types/routineCalendar.types";

/** What went wrong with the last action, and which devices' routines are missing or may be out of date. */
export function RoutineCalendarNotices({ calendars, errors }: RoutineCalendarNoticesProps) {
  const several = calendars.length > 1;
  const failures = [...errors, ...calendars.map(({ computer, error }) => error && several ? `${computer.name}: ${error}` : error)].filter((message) => message !== null);
  const problems = calendars.flatMap(({ computer, problem }) => problem ? [{ id: computer.id, problem }] : []);
  return <>
    {failures.map((message) => <p key={message} role="alert" className="mb-3 rounded-md bg-destructive/5 px-3 py-2 text-xs text-destructive">{message}</p>)}
    {problems.map(({ id, problem }) => <p key={id} role="status" className="mb-3 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{problem}</p>)}
  </>;
}
