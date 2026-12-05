import { formatRoutineInstant } from "@shared/bots/routines/describe";
import { heartbeatQuietGuidance } from "@shared/bots/heartbeat";
import type { Routine, RoutineRun } from "@shared/types/bots/routines.types";

/**
 * The instruction a routine run sends. It says the turn came from a schedule rather than a person, when it was due on the
 * routine's own clock (so "today" and "last week" resolve correctly near midnight), and that nobody may be watching.
 * Heartbeat/quiet routines also include `HEARTBEAT.md` (when enabled) and the silent `HEARTBEAT_OK` protocol.
 */
export function routinePrompt(
  routine: Pick<Routine, "name" | "instruction" | "timezone" | "quietWhenOk" | "useHeartbeatFile">,
  run: Pick<RoutineRun, "kind" | "scheduledFor">,
  heartbeatChecklist?: string | null,
  triggerContext?: string | null
): string {
  const when = formatRoutineInstant(run.scheduledFor, routine.timezone);
  const origin = run.kind === "scheduled"
    ? `your routine "${routine.name}", scheduled for ${when}`
    : run.kind === "event"
      ? `your event-triggered routine "${routine.name}", triggered at ${when}`
      : `your routine "${routine.name}", started by hand at ${when}`;
  const parts = [
    `This turn is ${origin}. The user may not be watching: do the task, then finish with a short report of the outcome.`
    + " Ask the user only when you cannot continue without them."
  ];
  if (routine.quietWhenOk || routine.useHeartbeatFile) {
    parts.push(heartbeatQuietGuidance(routine.useHeartbeatFile ? heartbeatChecklist ?? null : null));
  }
  if (triggerContext?.trim()) {
    parts.push(triggerContext.trim());
  }
  parts.push(routine.instruction);
  return parts.join("\n\n");
}
