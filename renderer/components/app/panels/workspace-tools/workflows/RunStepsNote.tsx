import { WorkflowAgentChips } from "./WorkflowAgentChips";
import type { WorkflowAgentChipsProps } from "@/components/app/types/workflowSurface.types";

/** Tells the person where their goal goes: the same text reaches every step, in order. */
export function RunStepsNote({ agents }: WorkflowAgentChipsProps) {
  return <section aria-label="Steps in this workflow" className="space-y-2 rounded-lg border bg-muted/30 p-3">
    <p className="text-xs text-muted-foreground">Your goal goes to every step, and each step sees what the ones before it produced.</p>
    <WorkflowAgentChips agents={agents} />
  </section>;
}
