import { describeRoutineSchedule } from "@shared/bots/routines/describe";
import type { LoopTrigger } from "@shared/types/loopTrigger.types";

/** One line for a trigger, such as "Weekdays at 09:00"; `workflowName` resolves the workflow a chain follows. */
export function describeLoopTrigger(trigger: LoopTrigger, workflowName: (id: string) => string | null): string {
  switch (trigger.kind) {
    case "manual": return "Manual";
    case "schedule": return describeRoutineSchedule(trigger.schedule);
    case "connector-poll": return `When ${trigger.tool} has new items (every ${trigger.pollMinutes} min)`;
    case "workflow-finished": {
      const source = workflowName(trigger.workflowId);
      return `After ${source ? `"${source}"` : "another workflow"} ${trigger.outcome === "any" ? "finishes" : "completes"}`;
    }
  }
}

/** The list line: the trigger plus whether it is armed; manual workflows have nothing to switch. */
export function summarizeLoopTrigger(trigger: LoopTrigger, enabled: boolean, workflowName: (id: string) => string | null): string {
  const text = describeLoopTrigger(trigger, workflowName);
  return trigger.kind === "manual" ? text : `${text} · ${enabled ? "on" : "off"}`;
}
