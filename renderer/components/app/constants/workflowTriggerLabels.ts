import type { LoopTriggerKind } from "@shared/types/loopTrigger.types";
import type { LoopTriggerOutcome } from "@/components/app/types/workflowTrigger.types";

export const LOOP_TRIGGER_KIND_LABELS: Readonly<Record<LoopTriggerKind, { label: string; description: string }>> = {
  manual: { label: "Manually", description: "Starts when you or an agent runs it." },
  schedule: { label: "On a schedule", description: "Runs at set times, such as weekday mornings." },
  "connector-poll": { label: "When something changes in a connected app", description: "Checks a connector tool and runs for new or changed items." },
  "workflow-finished": { label: "After another workflow finishes", description: "Runs when another workflow in this workspace ends." }
};

export const LOOP_TRIGGER_OUTCOME_LABELS: Readonly<Record<LoopTriggerOutcome, string>> = { completed: "When it completes", any: "Whenever it finishes" };
