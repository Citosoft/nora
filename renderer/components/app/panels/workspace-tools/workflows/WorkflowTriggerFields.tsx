import { useMemo } from "react";
import { LOOP_TRIGGER_KIND_LABELS } from "@/components/app/constants/workflowTriggerLabels";
import { workflowPollConnectors } from "@/components/app/logic/workflowTriggerSources";
import { RadioCardGroup } from "@/components/app/shared/RadioCardGroup";
import { RoutineConnectorPollFields } from "@/components/app/panels/bots/routines/RoutineConnectorPollFields";
import { RoutineScheduleFields } from "@/components/app/panels/bots/routines/RoutineScheduleFields";
import { ToggleButton } from "@/components/app/panels/settings/settingsUi";
import type { ConnectorPollScope } from "@/components/app/types/botRoutines.types";
import type { RadioCardOption } from "@/components/app/types/radioCardGroup.types";
import type { WorkflowTriggerFieldsProps } from "@/components/app/types/workflowTrigger.types";
import type { LoopTriggerKind } from "@shared/types/loopTrigger.types";
import { WorkflowChainFields } from "./WorkflowChainFields";

const OPTIONS: readonly RadioCardOption<LoopTriggerKind>[] = (Object.keys(LOOP_TRIGGER_KIND_LABELS) as LoopTriggerKind[])
  .map((id) => ({ id, ...LOOP_TRIGGER_KIND_LABELS[id] }));

/** "When should this run?": the trigger choice, the fields that trigger uses, and the switch that arms an automatic one. */
export function WorkflowTriggerFields({ draft, workspaceId, sources, onChange }: WorkflowTriggerFieldsProps) {
  const fields = { draft, disabled: false, onChange };
  const scope = useMemo((): ConnectorPollScope => ({
    filter: (connectors) => workflowPollConnectors(connectors, workspaceId),
    emptyMessage: "No connectors are turned on for this workspace. Turn one on in Settings, then come back to watch it.",
    unavailableLabel: "A connector this workspace can no longer use",
    note: "Nora calls the tool itself, without using the model, and starts the workflow only when items are new or changed. The first check just records what is there."
  }), [workspaceId]);
  return <div className="grid gap-5">
    <RadioCardGroup legend="When should this run?" options={OPTIONS} value={draft.trigger} columnsClassName="grid-cols-2" onChange={(trigger) => onChange({ trigger })} />
    {draft.trigger === "schedule" && <RoutineScheduleFields {...fields} />}
    {draft.trigger === "connector-poll" && <RoutineConnectorPollFields {...fields} scope={scope} />}
    {draft.trigger === "workflow-finished" && <WorkflowChainFields draft={draft} sources={sources} onChange={onChange} />}
    {draft.trigger !== "manual" && <div className="grid max-w-sm gap-2">
      <ToggleButton label="Enabled" accessibleName="Run this workflow automatically" checked={draft.enabled} onChange={(enabled) => onChange({ enabled })} />
      <p className="text-xs leading-5 text-muted-foreground">New automatic triggers start switched off, so nothing runs until you turn this on.</p>
    </div>}
  </div>;
}
