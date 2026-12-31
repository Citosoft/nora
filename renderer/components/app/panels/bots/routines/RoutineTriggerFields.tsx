import { useMemo } from "react";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { ROUTINE_TRIGGER_KIND_LABELS } from "@/components/app/constants/routineLabels";
import { routineChainSources, routinePollConnectors } from "@/components/app/logic/routineTriggerSources";
import { RadioCardGroup } from "@/components/app/shared/RadioCardGroup";
import { RoutineChainFields } from "./RoutineChainFields";
import { RoutineConnectorPollFields } from "./RoutineConnectorPollFields";
import { RoutineScheduleFields } from "./RoutineScheduleFields";
import type { ConnectorPollScope, RoutineTriggerFieldsProps, RoutineTriggerKind } from "@/components/app/types/botRoutines.types";
import type { RadioCardOption } from "@/components/app/types/radioCardGroup.types";

const OPTIONS: readonly RadioCardOption<RoutineTriggerKind>[] = (Object.keys(ROUTINE_TRIGGER_KIND_LABELS) as RoutineTriggerKind[])
  .map((id) => ({ id, ...ROUTINE_TRIGGER_KIND_LABELS[id] }));

/** What starts a run: a schedule, new items from a connector, or another routine finishing; only the chosen trigger's fields show. */
export function RoutineTriggerFields({ bot, routineId, routines, ...fields }: RoutineTriggerFieldsProps) {
  const { draft, disabled, onChange } = fields;
  // Connectors are read from this computer, so another one's routine keeps the connector it watches but cannot be given one here.
  const remote = useRemoteHost();
  const watches = routines.find((routine) => routine.id === routineId)?.trigger?.kind === "connector-poll";
  const options = remote && !watches ? OPTIONS.filter(({ id }) => id !== "connector-poll") : OPTIONS;
  const sources = useMemo(() => routineChainSources(routines, routineId), [routines, routineId]);
  const scope = useMemo((): ConnectorPollScope => ({
    filter: (connectors) => routinePollConnectors(connectors, bot, draft.workspaceId),
    emptyMessage: `${bot.name} has no connectors turned on. Choose its connectors in the bot's settings, then come back to watch one.`,
    unavailableLabel: `A connector ${bot.name} can no longer use`,
    note: `Nora calls the tool itself, without using the model, and wakes ${bot.name} only when items are new or changed. The first check just records what is there.`
  }), [bot, draft.workspaceId]);
  return <div className="grid gap-4">
    <RadioCardGroup legend="Trigger" options={options} value={draft.trigger} disabled={disabled} onChange={(trigger) => onChange({ trigger })} />
    {draft.trigger === "schedule" && <RoutineScheduleFields {...fields} />}
    {draft.trigger === "connector-poll" && (remote
      ? <p className="text-xs text-muted-foreground">This routine watches a connector on {remote.name}. To change which one, open Nora there.</p>
      : <RoutineConnectorPollFields {...fields} scope={scope} />)}
    {draft.trigger === "after-routine" && <RoutineChainFields {...fields} sources={sources} />}
  </div>;
}
