import { LOOP_RUN_GOAL_TEMPLATE_GROUPS } from "@/components/app/constants/loopRunGoalTemplates";
import { LOOP_RUN_REVIEW_FEEDBACK_TEMPLATE_ID, LOOP_RUN_SPEC_TEMPLATE_ID, LOOP_RUN_TASK_TEMPLATE_ID } from "@/components/app/logic/loopRunGoalTemplateUi";
import type { RunGoalTemplatePickerProps } from "@/components/app/types/workflowSurface.types";
import { Select } from "@/components/ui/select";

/** An optional shortcut that prefills the goal and guardrails from a common developer task. It is closed until it is needed. */
export function RunGoalTemplatePicker({ selectedId, selectedDescription, availability, onChange }: RunGoalTemplatePickerProps) {
  const unavailable = (id: string): boolean =>
    (id === LOOP_RUN_SPEC_TEMPLATE_ID && !availability.specs)
    || (id === LOOP_RUN_TASK_TEMPLATE_ID && !availability.tasks)
    || (id === LOOP_RUN_REVIEW_FEEDBACK_TEMPLATE_ID && !availability.reviewFeedback);
  return <details className="group rounded-md border border-border/60 px-3 py-2" open={selectedId !== ""}>
    <summary className="cursor-pointer select-none text-sm text-muted-foreground group-open:text-foreground">Start from a common task</summary>
    <div className="mt-3 space-y-2">
      <Select aria-label="Common task" value={selectedId} onChange={(event) => onChange(event.target.value)}>
        <option value="">None, I&apos;ll describe it myself</option>
        {LOOP_RUN_GOAL_TEMPLATE_GROUPS.map((group) => <optgroup key={group.id} label={group.label}>
          {group.templates.map((template) => <option key={template.id} value={template.id} disabled={unavailable(template.id)}>{template.label}</option>)}
        </optgroup>)}
      </Select>
      <p className="text-xs text-muted-foreground">{selectedDescription ?? "Fills in the goal and sensible limits. You can edit both."}</p>
    </div>
  </details>;
}
