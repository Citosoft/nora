import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { ROUTINE_TRIGGER_KIND_LABELS } from "@/components/app/constants/routineLabels";
import { routineChainSources } from "@/components/app/logic/routineTriggerSources";
import { RoutineChainFields } from "./RoutineChainFields";
import { RoutineConnectorPollFields } from "./RoutineConnectorPollFields";
import { RoutineScheduleFields } from "./RoutineScheduleFields";
import type { RoutineTriggerFieldsProps, RoutineTriggerKind } from "@/components/app/types/botRoutines.types";

const KINDS = Object.keys(ROUTINE_TRIGGER_KIND_LABELS) as RoutineTriggerKind[];

/** What starts a run: a schedule, new items from a connector, or another routine finishing; only the chosen trigger's fields show. */
export function RoutineTriggerFields({ bot, routineId, routines, ...fields }: RoutineTriggerFieldsProps) {
  const { draft, disabled, onChange } = fields;
  const sources = useMemo(() => routineChainSources(routines, routineId), [routines, routineId]);
  return <div className="grid gap-4">
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="sr-only">Trigger</legend>
      <div className="grid grid-cols-3 gap-2">
        {KINDS.map((kind) => <label key={kind}
          className={cn("flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm", draft.trigger === kind ? "border-primary bg-primary/5" : "hover:bg-muted/60")}>
          <input type="radio" name="routine-trigger" className="mt-1" checked={draft.trigger === kind} onChange={() => onChange({ trigger: kind })} />
          <span><span className="block font-medium">{ROUTINE_TRIGGER_KIND_LABELS[kind].label}</span>
            <span className="block text-xs text-muted-foreground">{ROUTINE_TRIGGER_KIND_LABELS[kind].description}</span></span>
        </label>)}
      </div>
    </fieldset>
    {draft.trigger === "schedule" && <RoutineScheduleFields {...fields} />}
    {draft.trigger === "connector-poll" && <RoutineConnectorPollFields {...fields} bot={bot} />}
    {draft.trigger === "after-routine" && <RoutineChainFields {...fields} sources={sources} />}
  </div>;
}
