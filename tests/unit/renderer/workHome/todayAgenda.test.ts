import { mergeTodayAgenda } from "@/components/app/logic/work-home/todayAgenda";
import type { RoutineCalendarDayEntry } from "@/components/app/types/routineCalendar.types";
import type { CalendarEvent } from "@shared/types/calendar/calendar.types";
import assert from "node:assert/strict";
import test from "node:test";

const NOW = Date.parse("2026-12-14T10:00:00.000Z");
const event = (id: string, start: string, end: string, allDay = false): CalendarEvent => ({ id, title: id, start, end, allDay });
const routine = (id: string, at: string) => ({ entry: { at, status: "scheduled" }, routine: { routine: { id, name: id, active: true }, bot: null } }) as unknown as RoutineCalendarDayEntry;

test("mergeTodayAgenda interleaves events and routines by time, all-day first", () => {
  const rows = mergeTodayAgenda([event("lunch", "2026-12-14T12:00:00.000Z", "2026-12-14T13:00:00.000Z"), event("holiday", "2026-12-14T00:00:00.000Z", "2026-12-15T00:00:00.000Z", true)],
    [routine("digest", "2026-12-14T11:00:00.000Z"), routine("report", "2026-12-14T14:00:00.000Z")], NOW);
  assert.deepEqual(rows.map((row) => row.kind === "event" ? row.event.id : row.item.routine.routine.id), ["holiday", "digest", "lunch", "report"]);
});

test("mergeTodayAgenda drops finished events and marks the one under way", () => {
  const rows = mergeTodayAgenda([event("done", "2026-12-14T08:00:00.000Z", "2026-12-14T09:00:00.000Z"), event("now", "2026-12-14T09:30:00.000Z", "2026-12-14T10:30:00.000Z"),
    event("past-point", "2026-12-14T09:00:00.000Z", "2026-12-14T09:00:00.000Z"), event("next-point", "2026-12-14T11:00:00.000Z", "2026-12-14T11:00:00.000Z")], [], NOW);
  assert.deepEqual(rows.map((row) => row.kind === "event" && [row.event.id, row.inProgress]), [["now", true], ["next-point", false]]);
});
