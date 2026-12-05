import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ROUTINE_CHAIN_STATUS_LABELS } from "@/components/app/constants/routineLabels";
import type { RoutineChainFieldsProps, RoutineChainStatus } from "@/components/app/types/botRoutines.types";

const label = "text-xs font-medium text-muted-foreground";
const STATUSES = Object.keys(ROUTINE_CHAIN_STATUS_LABELS) as RoutineChainStatus[];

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
    <div className="grid gap-2" role="radiogroup" aria-label="When to run">
      <span className={label}>When it finishes</span>
      <div className="grid grid-cols-2 gap-2">
        {STATUSES.map((status) => <label key={status}
          className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm", draft.onStatus === status ? "border-primary bg-primary/5" : "hover:bg-muted/60")}>
          <input type="radio" name="routine-chain-status" checked={draft.onStatus === status} onChange={() => onChange({ onStatus: status })} />
          {ROUTINE_CHAIN_STATUS_LABELS[status]}
        </label>)}
      </div>
    </div>
  </fieldset>;
}
