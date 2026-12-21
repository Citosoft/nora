import { cn } from "@/lib/utils";
import type { WorkflowTemplateStep } from "@shared/types/workflows/workflowTemplate.types";

/** A tiny map of a template's steps: dots for agents, a ringed dot where a person approves. */
export function MiniPipeline({ steps }: { steps: readonly WorkflowTemplateStep[] }) {
  const approves = steps.some((step) => step.kind === "approval");
  return <div className="flex items-center gap-2">
    <span aria-hidden="true" className="flex items-center">{steps.map((step, index) => <span key={step.name} className="flex items-center">
      {index > 0 && <span className="h-px w-3.5 bg-border transition-colors duration-300 group-hover/card:bg-primary/60" />}
      <span className={cn("rounded-full transition-colors duration-300",
        step.kind === "approval" ? "size-3 border-2 border-primary bg-background" : step.kind === "reviewer" ? "size-2 rounded-[3px] bg-muted-foreground/70 group-hover/card:bg-primary/80" : "size-2 bg-muted-foreground/70 group-hover/card:bg-primary/80")} />
    </span>)}</span>
    <span className="text-[11px] text-muted-foreground">{steps.length} steps{approves ? " · you approve" : ""}</span>
  </div>;
}
