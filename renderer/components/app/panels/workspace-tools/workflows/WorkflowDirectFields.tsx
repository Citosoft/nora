import { useState } from "react";
import { Field } from "@/components/app/shared/Field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { WorkflowStageEditorProps } from "@/components/app/types/workflowSurface.types";
import { parseArguments } from "@shared/loops/steps";

export function WorkflowDirectFields({ stage, stages, index, onChange, onInvalid }: Pick<WorkflowStageEditorProps, "stage" | "stages" | "index" | "onChange" | "onInvalid">) {
  const [args, setArgs] = useState(() => stage.kind === "connector-action" ? JSON.stringify(stage.arguments, null, 2) : "{}");
  const [error, setError] = useState(false);
  if (stage.kind === "condition") return <>
    <Field label="JSONata condition"><Textarea value={stage.expression} placeholder={'trigger.items[0].priority = "high"'}
      onChange={event => onChange({ ...stage, expression: event.target.value })} /></Field>
    <p className="text-xs text-muted-foreground">Return true or false. Choose a later stage to continue from, or end this run.</p>
    {(["whenTrue", "whenFalse"] as const).map(key => <Field key={key} label={key === "whenTrue" ? "If true" : "If false"}>
      <Select value={stage[key] ?? ""} onChange={event => onChange({ ...stage, [key]: event.target.value || null })}>
        <option value="">End workflow</option>
        {stage[key] && !stages.slice(index + 1).some(item => item.id === stage[key]) ? <option value={stage[key]}>Choose a later stage</option> : null}
        {stages.slice(index + 1).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
    </Field>)}
  </>;
  if (stage.kind !== "connector-action") return null;
  return <>
    <Field label="Connector ID"><Input value={stage.connectorId} onChange={event => onChange({ ...stage, connectorId: event.target.value })} /></Field>
    <Field label="Tool name"><Input value={stage.toolName} onChange={event => onChange({ ...stage, toolName: event.target.value })} /></Field>
    <Field label="Tool arguments (JSON)"><Textarea value={args} aria-invalid={error} onChange={event => {
      const text = event.target.value;
      setArgs(text);
      try { onChange({ ...stage, arguments: parseArguments(text) }); setError(false); onInvalid(false); }
      catch { setError(true); onInvalid(true); }
    }} /></Field>
    {error ? <p role="alert">Enter a valid JSON object.</p> : null}
    <p className="text-xs text-muted-foreground">Use a reference such as {"{{trigger.objective}}"} or {"{{steps.stage-id.output.title}}"} in a value.</p>
  </>;
}
