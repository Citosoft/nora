import { describe, expect, it } from "vitest";
import type { RoutineForm } from "@/types/routineEditor.types";
import { createDemoRuntime } from "@/demo/runtime";
import { newRoutineForm, parseRoutineTime, ROUTINE_REPEATS, routineInputFromForm } from "@/state/routineForm";

const now = new Date("2026-11-16T12:00:00.000Z");
const form = (patch: Partial<RoutineForm> = {}): RoutineForm => ({ ...newRoutineForm("studio", now), timezone: "Europe/London", name: " Brief ", instruction: "Summarise my email.", ...patch });
const result = (patch: Partial<RoutineForm>) => routineInputFromForm(form(patch), "nova", now);
const schedule = (patch: Partial<RoutineForm>) => { const built = result(patch); return built.ok ? built.input.schedule : built.error; };

describe("creating a routine on a phone", () => {
  it("starts as a weekday-morning routine that reports in the chat", () => {
    expect(result({})).toEqual({ ok: true, input: { botId: "nova", name: "Brief", instruction: "Summarise my email.", active: true, timezone: "Europe/London",
      schedule: { kind: "weekdays", time: "09:00" }, trigger: { kind: "schedule" }, workspaceId: "studio", runIn: "chat", missedPolicy: "skip" } });
  });

  it("builds every schedule it offers from what was typed", () => {
    expect(schedule({ kind: "hourly", minute: "15", time: "nonsense" })).toEqual({ kind: "hourly", minute: 15 });
    expect(schedule({ kind: "weekly", weekday: 0, time: "6pm" })).toEqual({ kind: "weekly", weekday: 0, time: "18:00" });
    expect(schedule({ kind: "monthly", day: "31" })).toEqual({ kind: "monthly", day: 31, time: "09:00" });
    expect(result({ kind: "once", date: "2026-11-17" })).toMatchObject({ ok: true, input: { schedule: { kind: "once", date: "2026-11-17", time: "09:00" }, missedPolicy: "run-once" } });
    for (const { id } of ROUTINE_REPEATS) expect(result({ kind: id }).ok).toBe(true);
  });

  it("reads times the way people type them", () => {
    expect(["9", "9:30", "0930", "9.30", "9:30 pm", "12am", "12 PM"].map(parseRoutineTime)).toEqual(["09:00", "09:30", "09:30", "09:30", "21:30", "00:00", "12:00"]);
    expect(["", "25:00", "9:75", "13pm", "noon"].map(parseRoutineTime)).toEqual([null, null, null, null, null]);
  });

  it("says what to correct", () => {
    expect(result({ name: " " })).toMatchObject({ error: expect.stringContaining("name") });
    expect(result({ time: "later" })).toMatchObject({ error: expect.stringContaining("time") });
    expect(result({ kind: "hourly", minute: "60" })).toMatchObject({ error: expect.stringContaining("minute") });
    expect(result({ kind: "monthly", day: "0" })).toMatchObject({ error: expect.stringContaining("day") });
    expect(result({ kind: "once", date: "2026-02-30" })).toMatchObject({ error: expect.stringContaining("date") });
    expect(result({ kind: "once", date: "2026-11-15" })).toMatchObject({ error: expect.stringContaining("still to come") });
  });

  it("shows a new routine in the demo", async () => {
    const { client, dispose } = createDemoRuntime(() => now.toISOString());
    const built = result({});
    if (!built.ok) throw new Error(built.error);
    await client.computerRoutines({ kind: "create", routine: built.input });
    expect((await client.botRoutines("nova")).at(-1)).toMatchObject({ name: "Brief", when: "Weekdays at 09:00", nextRunAt: "2026-11-17T09:00:00.000Z" });
    dispose();
  });
});
