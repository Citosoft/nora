import type { LoopRun } from "@shared/appTypes";
import type { LoopDefinition } from "@shared/types/loop.types";

const MAX_OBJECTIVE_CHARS = 8_000;
const MAX_SUMMARY_CHARS = 2_000;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** A run needs a goal; automatic starts say why they started so the first stage knows what it is reacting to. */
export function scheduledObjective(workflowName: string, at: Date): string {
  return `"${workflowName}" started automatically on its schedule (${at.toISOString()}).`;
}

export function connectorChangeObjective(workflowName: string, pollContext: string): string {
  return clip(`"${workflowName}" started automatically because something changed in a connected app.\n\n${pollContext}`, MAX_OBJECTIVE_CHARS);
}

function lastSummary(run: LoopRun): string | null {
  for (let index = run.iterations.length - 1; index >= 0; index -= 1) {
    const results = run.iterations[index]?.results ?? [];
    const last = results[results.length - 1];
    if (last?.summary.trim()) return clip(last.summary.trim(), MAX_SUMMARY_CHARS);
  }
  return null;
}

export function followUpObjective(workflowName: string, source: LoopRun): string {
  const outcome = source.status === "completed" ? "completed" : "was cancelled";
  const summary = lastSummary(source);
  return clip([
    `"${workflowName}" started automatically after "${source.definition.name}" ${outcome}.`,
    source.objective.trim() ? `That run's goal: ${clip(source.objective.trim(), MAX_SUMMARY_CHARS)}` : null,
    summary ? `Its last summary:\n${summary}` : null
  ].filter((part): part is string => part !== null).join("\n\n"), MAX_OBJECTIVE_CHARS);
}

/** An automatic run carries the workflow's default goal first, then says what started it; without a default goal the start note is the goal. */
export function automaticRunObjective(definition: Pick<LoopDefinition, "defaultGoal">, startNote: string): string {
  const goal = definition.defaultGoal.trim();
  return goal ? clip(`${goal}\n\n${startNote}`, MAX_OBJECTIVE_CHARS) : startNote;
}
