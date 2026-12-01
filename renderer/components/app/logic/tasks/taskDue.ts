import { daysUntilDue, taskDueStatus } from "@shared/tasks/taskDueDate";
import type { TaskDueStatus } from "@shared/types/tasks/taskSource.types";

/** Due dates are calendar days, so format them in UTC to keep the stored day regardless of the user's time zone. */
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Short, relative wording for a due date: "Overdue 3d", "Due today", "Due tomorrow", "Due Fri", "Due 12 Jan". */
export function describeTaskDue(dueDate: string, today: string): { label: string; status: TaskDueStatus; fullDate: string } {
  const status = taskDueStatus(dueDate, today);
  const days = daysUntilDue(dueDate, today);
  const date = new Date(`${dueDate}T00:00:00Z`);
  const fullDate = DAY_MONTH_YEAR.format(date);
  if (status === "overdue") return { label: `Overdue ${-days}d`, status, fullDate };
  if (status === "today") return { label: "Due today", status, fullDate };
  if (days === 1) return { label: "Due tomorrow", status, fullDate };
  if (status === "soon") return { label: `Due ${WEEKDAY.format(date)}`, status, fullDate };
  const sameYear = dueDate.slice(0, 4) === today.slice(0, 4);
  return { label: `Due ${sameYear ? DAY_MONTH.format(date) : fullDate}`, status, fullDate };
}
