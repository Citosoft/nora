import { describe, expect, it } from "vitest";
import type { RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import { presentBotNotifications, presentRoutine, previewRoutineAction } from "@/state/botProfile";
import { createDemoRuntime } from "@/demo/runtime";

const now = new Date(2026, 11, 22, 9, 0);
const at = (day: number): string => new Date(2026, 11, day, 8, 0).toISOString();
const routine = (overrides: Partial<RemoteRoutine> = {}): RemoteRoutine => ({ id: "brief", name: "Brief", instruction: "Summarise.", when: "Every day at 08:00", active: true,
  autoPausedReason: null, nextRunAt: at(23), current: null, lastRun: { status: "succeeded", at: at(22) }, ...overrides });

describe("a bot's routines", () => {
  it("say when they run next and how they last went", () => {
    expect(presentRoutine(routine(), now)).toMatchObject({ status: null, nextRun: expect.stringMatching(/^Tomorrow /), lastRun: { label: "Last run", at: expect.stringMatching(/^Today /) } });
    expect(presentRoutine(routine({ lastRun: null, nextRunAt: null }), now)).toMatchObject({ nextRun: "Not scheduled", lastRun: { at: "Never" } });
  });

  it("point out what is unusual, with work in progress first", () => {
    const failed = { lastRun: { status: "failed" as const, at: at(21) } };
    expect(presentRoutine(routine(failed), now)).toMatchObject({ status: "Failed", lastRun: { label: "Last run failed" } });
    expect(presentRoutine(routine({ ...failed, active: false }), now).status).toBe("Paused");
    expect(presentRoutine(routine({ ...failed, active: false, current: "needs-attention" }), now).status).toBe("Needs you");
    expect(presentRoutine(routine({ active: false, autoPausedReason: "Failed 3 times" }), now).notice).toBe("Failed 3 times");
  });

  it("show a change before the computer confirms it, to that routine only", () => {
    const list = [routine(), routine({ id: "other" })];
    expect(previewRoutineAction(list, { routineId: "brief", action: "pause" }).map(({ active }) => active)).toEqual([false, true]);
    expect(previewRoutineAction(list, { routineId: "other", action: "run" }).map(({ current }) => current)).toEqual([null, "running"]);
  });
});

describe("a bot's notifications", () => {
  const phone = { supported: true, enabled: true };
  it("follow the bot's choice unless the computer sends nothing", () => {
    expect(presentBotNotifications({ enabled: true, computerEnabled: true }, phone)).toMatchObject({ on: true, locked: false });
    expect(presentBotNotifications({ enabled: false, computerEnabled: true }, phone)).toMatchObject({ on: false, locked: false });
    expect(presentBotNotifications({ enabled: true, computerEnabled: false }, phone)).toMatchObject({ on: false, locked: true });
  });
  it("say when this phone itself is silent", () => {
    expect(presentBotNotifications({ enabled: true, computerEnabled: true }, { supported: true, enabled: false }).detail).toMatch(/this phone/);
  });
});

it("the demo pauses, resumes and mutes one bot at a time", async () => {
  const { client, dispose } = createDemoRuntime();
  const [first] = await client.botRoutines("nova");
  const paused = await client.updateBotRoutine("nova", { routineId: first!.id, action: "pause" });
  expect(paused[0]).toMatchObject({ active: false, nextRunAt: null });
  expect((await client.updateBotRoutine("nova", { routineId: first!.id, action: "resume" }))[0]?.nextRunAt).toBe(first!.nextRunAt);
  expect((await client.setBotNotifications("nova", false)).enabled).toBe(false);
  expect((await client.botNotifications("scout")).enabled).toBe(true);
  dispose();
});
