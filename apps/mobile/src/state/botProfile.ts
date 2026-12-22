import type { BotNotifications, BotRoutineActionRequest, RemoteRoutine } from "@shared/types/remote-access/botProfile.types";
import type { BotNotificationsPresentation, RoutinePresentation } from "@/types/botProfile.types";
import { chatTime } from "./relativeTime";

/** What the "Add a routine" row leaves in the message field: bots set up their own routines when asked. */
export const NEW_ROUTINE_DRAFT = "Set up a routine to ";

const lastRunLabels: Record<NonNullable<RemoteRoutine["lastRun"]>["status"], string> = {
  succeeded: "Last run", failed: "Last run failed", interrupted: "Last run interrupted", cancelled: "Last run cancelled"
};

export function presentRoutine(routine: RemoteRoutine, now: Date): RoutinePresentation {
  const status = routine.current === "running" ? "Running" : routine.current === "needs-attention" ? "Needs you"
    : !routine.active ? "Paused" : routine.lastRun?.status === "failed" ? "Failed" : null;
  return {
    icon: routine.active ? "time-outline" : "pause-circle-outline",
    status,
    nextRun: !routine.active ? "Paused" : routine.nextRunAt ? chatTime(routine.nextRunAt, now) : "Not scheduled",
    lastRun: { label: lastRunLabels[routine.lastRun?.status ?? "succeeded"], at: routine.lastRun ? chatTime(routine.lastRun.at, now) : "Never" },
    notice: routine.active ? null : routine.autoPausedReason
  };
}

/** The list as it will look once the computer applies an action. */
export function previewRoutineAction(routines: readonly RemoteRoutine[], { routineId, action }: BotRoutineActionRequest): RemoteRoutine[] {
  return routines.map((routine) => routine.id !== routineId ? routine
    : action === "run" ? { ...routine, current: "running" } : { ...routine, active: action === "resume", nextRunAt: null });
}

/** `phone` is this device's own notification setting; the web app has none, and the choice still counts on the user's phones. */
export function presentBotNotifications({ enabled, computerEnabled }: BotNotifications, phone: { supported: boolean; enabled: boolean }): BotNotificationsPresentation {
  if (!computerEnabled) return { on: false, detail: "“Notify my phone” is off on this computer", locked: true };
  if (enabled && phone.supported && !phone.enabled) return { on: true, detail: "Off for this phone in Settings", locked: false };
  return { on: enabled, detail: phone.supported ? "When it finishes or needs you" : "On your phone, when it finishes or needs you", locked: false };
}
