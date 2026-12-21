import { Plus, Repeat2 } from "lucide-react";
import type { WorkflowEmptyStateProps } from "@/components/app/types/workflowFlow.types";
import { Button } from "@/components/ui/button";
import { FlowDiagram } from "./FlowDiagram";
import { TemplateRow } from "./TemplateRow";

/**
 * The page for a workspace with no workflows: what they are, an animated example, and templates to start from.
 * It is sized to fit without scrolling in a normal window; a very short window scrolls rather than clipping.
 */
export function WorkflowEmptyState({ workspaceName, groups, roleLabel, onCreate, onSelect }: WorkflowEmptyStateProps) {
  return <section aria-label="Workflows" className="h-full min-h-0 overflow-y-auto">
    <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col justify-center gap-6 px-6 py-6 sm:px-10">
      <header className="flex flex-col items-center gap-4 text-center">
        <span className="flex items-center gap-1.5 rounded-full border bg-card/60 px-3 py-1 text-xs text-muted-foreground">
          <Repeat2 className="size-3.5" aria-hidden="true" />Workflows · {workspaceName}</span>
        <h1 className="bg-gradient-to-b from-foreground to-foreground/55 bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-5xl">Turn any process into a button</h1>
        <p className="max-w-xl text-balance text-sm leading-relaxed text-muted-foreground sm:text-base [@media(max-height:760px)]:hidden">
          Chain agents, add a review, and approve from your phone. Describe the steps once, then run them whenever you like, or let Nora start them on a schedule.</p>
        <Button type="button" size="lg" className="gap-2 rounded-full px-6 shadow-[0_0_28px_-6px_hsl(var(--primary)/0.55)]" onClick={onCreate}><Plus className="size-4" aria-hidden="true" />Create a workflow</Button>
      </header>
      <div className="wf-canvas overflow-hidden rounded-2xl border px-6 pb-6 pt-5"><FlowDiagram /></div>
      <TemplateRow groups={groups} roleLabel={roleLabel} onSelect={onSelect} />
    </div>
  </section>;
}
