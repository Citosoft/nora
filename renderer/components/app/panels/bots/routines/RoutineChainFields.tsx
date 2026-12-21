import { Select } from "@/components/ui/select";
import { ROUTINE_CHAIN_STATUS_LABELS } from "@/components/app/constants/routineLabels";
import { RadioCardGroup } from "@/components/app/shared/RadioCardGroup";
import type { RoutineChainFieldsProps, RoutineChainStatus } from "@/components/app/types/botRoutines.types";
import type { RadioCardOption } from "@/components/app/types/radioCardGroup.types";

const label = "text-xs font-medium text-muted-foreground";
const STATUS_OPTIONS: readonly RadioCardOption<RoutineChainStatus>[] = (Object.keys(ROUTINE_CHAIN_STATUS_LABELS) as RoutineChainStatus[])
  .map((id) => ({ id, label: ROUTINE_CHAIN_STATUS_LABELS[id] }));

/** Which of the bot's routines this one follows, and whether it waits for that routine to succeed. */
export function RoutineChainFields({ draft, disabled, sources, onChange }: RoutineChainFieldsProps) {
  if (!sources.length) return <p className="text-xs text-muted-foreground">Add another routine to this bot first, then this one can run after it.</p>;
  return <fieldset className="grid gap-4" disabled={disabled}>
    <legend className="sr-only">Run after another routine</legend>
    <label className="grid max-w-sm gap-1"><span className={label}>Run after</span>
      <Select aria-label="Source routine" value={draft.sourceRoutineId} onChange={(event) => onChange({ sourceRoutineId: event.target.value })}>
        <option value="">Choose a routine</option>
        {sources.map((routine) => <option key={routine.id} value={routine.id}>{routine.name}</option>)}
      </Select></label>
    <div className="grid gap-2">
      <span className={label}>When it finishes</span>
      <RadioCardGroup legend="When to run" options={STATUS_OPTIONS} value={draft.onStatus} columnsClassName="grid-cols-2" onChange={(onStatus) => onChange({ onStatus })} />
    </div>
  </fieldset>;
}
