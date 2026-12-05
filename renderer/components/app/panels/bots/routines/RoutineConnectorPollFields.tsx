import type { ReactNode } from "react";
import { ROUTINE_MINIMUM_INTERVAL_MINUTES } from "@shared/bots/routines/contracts";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { parseRoutineToolArgs, routineTriggerFromDraft } from "@/components/app/logic/routineEditor";
import { routinePollConnectors } from "@/components/app/logic/routineTriggerSources";
import type { RoutineConnectorPollFieldsProps } from "@/components/app/types/botRoutines.types";

const label = "text-xs font-medium text-muted-foreground";
const integer = (value: string, fallback: number): number => Number.isFinite(Number.parseInt(value, 10)) ? Number.parseInt(value, 10) : fallback;

function Field({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <label className="grid content-start gap-1"><span className={label}>{title}</span>{children}
    {hint && <span className="text-xs text-muted-foreground">{hint}</span>}</label>;
}

/**
 * A connector tool Nora calls directly on an interval, without the model; the bot only runs when the tool returns new or changed
 * items. The first check records a baseline and does not wake the bot.
 */
export function RoutineConnectorPollFields({ draft, disabled, bot, onChange }: RoutineConnectorPollFieldsProps) {
  const { connectors, loadError } = useNoraConnectors();
  const available = routinePollConnectors(connectors ?? [], bot, draft.workspaceId);
  const connector = available.find((entry) => entry.id === draft.connectorId) ?? null;
  const tools = connector?.tools ?? [];
  const tool = tools.find((entry) => entry.name === draft.tool) ?? null;
  const args = parseRoutineToolArgs(draft.toolArgs);
  const trigger = routineTriggerFromDraft(draft);
  // The connector and tool lists say what is missing on their own; only explain problems the fields do not show.
  const problem = !trigger.ok && args.ok && draft.connectorId && draft.tool.trim() ? trigger.error : null;
  if (connectors && !available.length && !draft.connectorId) {
    return <p className="text-xs text-muted-foreground">{bot.name} has no connectors turned on. Choose its connectors in the bot's settings, then come back to watch one.</p>;
  }
  return <fieldset className="grid gap-3" disabled={disabled}>
    <legend className="sr-only">Connector trigger</legend>
    {loadError && <p role="alert" className="text-xs text-destructive">{loadError}</p>}
    <div className="grid grid-cols-3 gap-3">
      <Field title="Connector">
        <Select aria-label="Connector" value={draft.connectorId} disabled={disabled || !connectors} onChange={(event) => onChange({ connectorId: event.target.value, tool: "" })}>
          <option value="">{connectors ? "Choose a connector" : "Loading connectors…"}</option>
          {connectors && draft.connectorId && !connector && <option value={draft.connectorId}>A connector {bot.name} can no longer use</option>}
          {available.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </Select></Field>
      <Field title="Tool">
        {/* A connector that has not listed its tools yet still accepts a typed tool name. */}
        {tools.length ? <Select aria-label="Tool" value={draft.tool} disabled={disabled || !connector} onChange={(event) => onChange({ tool: event.target.value })}>
          <option value="">Choose a tool</option>
          {draft.tool && !tool && <option value={draft.tool}>{draft.tool}</option>}
          {tools.map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
        </Select> : <Input aria-label="Tool" value={draft.tool} spellCheck={false} className="font-mono" placeholder="list_issues" disabled={disabled || !draft.connectorId}
          onChange={(event) => onChange({ tool: event.target.value })} />}
      </Field>
      <Field title="Check every (minutes)">
        <Input type="number" min={ROUTINE_MINIMUM_INTERVAL_MINUTES} value={draft.pollMinutes} onChange={(event) => onChange({ pollMinutes: integer(event.target.value, draft.pollMinutes) })} />
      </Field>
    </div>
    {tool?.description && <p className="-mt-1 line-clamp-2 text-xs text-muted-foreground">{tool.description}</p>}
    <Field title="Tool arguments (JSON, optional)">
      <Textarea value={draft.toolArgs} rows={3} spellCheck={false} className="font-mono text-xs" placeholder='{"state": "open"}' aria-invalid={!args.ok}
        onChange={(event) => onChange({ toolArgs: event.target.value })} />
    </Field>
    {!args.ok && <p role="alert" className="-mt-2 text-xs text-destructive">{args.error}</p>}
    <div className="grid grid-cols-3 gap-3">
      <div className="col-span-2"><Field title="Items to watch (JSONata, optional)" hint="Picks the list of items from the tool's result; leave blank to watch the whole result.">
        <Input value={draft.select} spellCheck={false} className="font-mono" placeholder="issues" onChange={(event) => onChange({ select: event.target.value })} />
      </Field></div>
      <Field title="Item id field (optional)" hint="Defaults to id or url.">
        <Input value={draft.idField} spellCheck={false} className="font-mono" placeholder="id" onChange={(event) => onChange({ idField: event.target.value })} />
      </Field>
    </div>
    {problem && <p role="alert" className="text-xs text-destructive">{problem}</p>}
    <p className="text-xs text-muted-foreground">Nora calls the tool itself, without using the model, and wakes {bot.name} only when items are new or changed. The first check just records what is there.</p>
  </fieldset>;
}
