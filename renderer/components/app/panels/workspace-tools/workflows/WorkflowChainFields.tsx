import { Select } from "@/components/ui/select";
import { LOOP_TRIGGER_OUTCOME_LABELS } from "@/components/app/constants/workflowTriggerLabels";
import { RadioCardGroup } from "@/components/app/shared/RadioCardGroup";
import type { LoopTriggerOutcome, WorkflowChainFieldsProps } from "@/components/app/types/workflowTrigger.types";
import type { RadioCardOption } from "@/components/app/types/radioCardGroup.types";

const label = "text-xs font-medium text-muted-foreground";
const OUTCOME_OPTIONS: readonly RadioCardOption<LoopTriggerOutcome>[] = (Object.keys(LOOP_TRIGGER_OUTCOME_LABELS) as LoopTriggerOutcome[])
  .map((id) => ({ id, label: LOOP_TRIGGER_OUTCOME_LABELS[id] }));

/** Which other workflow this one follows, and whether it waits for that workflow to complete. */
export function WorkflowChainFields({ draft, sources, onChange }: WorkflowChainFieldsProps) {
  if (!sources.length) return <p className="text-xs text-muted-foreground">Save another workflow in this workspace first, then this one can run after it.</p>;
  return <div className="grid gap-4">
    <label className="grid max-w-sm gap-1"><span className={label}>Run after</span>
      <Select aria-label="Source workflow" value={draft.afterWorkflowId} onChange={(event) => onChange({ afterWorkflowId: event.target.value })}>
        <option value="">Choose a workflow</option>
        {sources.map((source) => <option key={source.id} value={source.id}>{source.name}</option>)}
      </Select></label>
    <div className="grid gap-2">
      <span className={label}>Run it</span>
      <RadioCardGroup legend="When the other workflow finishes" options={OUTCOME_OPTIONS} value={draft.outcome} columnsClassName="grid-cols-2"
        onChange={(outcome) => onChange({ outcome })} />
    </div>
  </div>;
}
