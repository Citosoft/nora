import { describeRoutineWhen } from "@shared/bots/routines/describe";
import { nextRoutineOccurrence } from "@shared/bots/routines/schedule";
import type { BotNotifications, RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";

const FRIDAY = 5;

function demoRoutines(now: string): Record<string, RemoteRoutine[]> {
  const today = new Date(now);
  const at = (days: number, hour: number, minute = 0): string => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days, hour, minute).toISOString();
  const lastFriday = -((today.getDay() - FRIDAY + 6) % 7 + 1);
  return {
    nora: [
      { id: "demo-morning-brief", name: "Morning brief", instruction: "Tell me what finished overnight, what needs me and what is planned for today.", when: "Weekdays at 08:30",
        active: true, autoPausedReason: null, nextRunAt: at(1, 8, 30), current: null, lastRun: { status: "succeeded", at: at(-1, 8, 30) } }
    ],
    nova: [
      { id: "demo-morning-tests", name: "Morning test check", instruction: "Run the test suite and tell me about anything that failed or got slower since yesterday.", when: "Every day at 08:00",
        active: true, autoPausedReason: null, nextRunAt: at(1, 8), current: null, lastRun: { status: "succeeded", at: at(-1, 8) } },
      { id: "demo-weekly-review", name: "Weekly review", instruction: "Go through this week's changes and list the three that most need a second look.", when: "Every Friday at 16:00",
        active: false, autoPausedReason: null, nextRunAt: null, current: null, lastRun: { status: "failed", at: at(lastFriday, 16) } }
    ],
    scout: [
      { id: "demo-reading-list", name: "Reading list", instruction: "Find new articles about offline-first apps and summarise the best two.", when: "Every day at 07:30",
        active: true, autoPausedReason: null, nextRunAt: at(1, 7, 30), current: "running", lastRun: { status: "succeeded", at: at(-1, 7, 30) } }
    ]
  };
}

/** When the paused weekly routine would run again once resumed. */
function nextFriday(now: string): string {
  const today = new Date(now);
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + (FRIDAY - today.getDay() + 6) % 7 + 1, 16).toISOString();
}

/** Routines and notification choices for the demo's bots, kept only while the demo is open. */
export function demoBotProfiles(now: () => string): Pick<RuntimeClient, "botRoutines" | "computerRoutines" | "updateBotRoutine" | "botNotifications" | "setBotNotifications"> {
  const routines = demoRoutines(now());
  const nextRuns = new Map(Object.values(routines).flat().map((routine) => [routine.id, routine.nextRunAt ?? nextFriday(now())]));
  const muted = new Set<string>();
  const notifications = (botId: string): BotNotifications => ({ enabled: !muted.has(botId), computerEnabled: true });
  return {
    botRoutines: async (botId) => structuredClone(routines[botId] ?? []),
    computerRoutines: async (request) => {
      if (request.kind !== "create") throw new Error("This cannot be changed in demo mode.");
      const { botId, name, instruction, active, schedule, timezone } = request.routine;
      const nextRunAt = nextRoutineOccurrence(schedule, timezone, new Date(now()))?.toISOString() ?? null;
      const routine: RemoteRoutine = { id: `demo-routine-${nextRuns.size + 1}`, name, instruction, when: describeRoutineWhen(request.routine, () => null), active,
        autoPausedReason: null, nextRunAt, current: null, lastRun: null };
      routines[botId] = [...routines[botId] ?? [], routine];
      nextRuns.set(routine.id, nextRunAt ?? now());
      return { kind: "list", list: { routines: [], runs: [] } };
    },
    updateBotRoutine: async (botId, { routineId, action }) => {
      const updated = (routines[botId] ?? []).map((routine): RemoteRoutine => routine.id !== routineId ? routine
        : action === "run" ? { ...routine, current: "running" }
          : { ...routine, active: action === "resume", nextRunAt: action === "resume" ? nextRuns.get(routine.id) ?? null : null });
      routines[botId] = updated;
      return structuredClone(updated);
    },
    botNotifications: async (botId) => notifications(botId),
    setBotNotifications: async (botId, enabled) => {
      if (enabled) muted.delete(botId); else muted.add(botId);
      return notifications(botId);
    }
  };
}
