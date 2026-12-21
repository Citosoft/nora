import { connectorPollTriggerSchema, ROUTINE_MINIMUM_INTERVAL_MINUTES } from "@shared/bots/routines/contracts";
import type { ConnectorPollDraftResult, RoutineConnectorPollDraft, RoutineConnectorPollTrigger, RoutineToolArgsResult } from "@/components/app/types/botRoutines.types";

/** How often a new connector trigger checks, in minutes. */
export const DEFAULT_POLL_MINUTES = 15;

export function newConnectorPollDraft(): RoutineConnectorPollDraft {
  return { connectorId: "", tool: "", toolArgs: "", select: "", idField: "", pollMinutes: DEFAULT_POLL_MINUTES };
}

/** The draft fields a connector-poll trigger sets. */
export function connectorPollDraftFields(trigger: RoutineConnectorPollTrigger): RoutineConnectorPollDraft {
  return { connectorId: trigger.connectorId, tool: trigger.tool, toolArgs: Object.keys(trigger.args).length ? JSON.stringify(trigger.args, null, 2) : "",
    select: trigger.select ?? "", idField: trigger.idField ?? "", pollMinutes: trigger.pollMinutes };
}

/** Reads typed tool arguments: blank is none, anything else must be a JSON object. */
export function parseConnectorToolArgs(text: string): RoutineToolArgsResult {
  if (!text.trim()) return { ok: true, args: {} };
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "Arguments must be valid JSON." }; }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { ok: false, error: "Arguments must be a JSON object, such as {\"state\": \"open\"}." };
  return { ok: true, args: Object.fromEntries(Object.entries(parsed)) };
}

/** The first thing stopping a connector trigger from saving, in the editor's words. */
function connectorPollProblem(draft: RoutineConnectorPollDraft, path: PropertyKey | undefined): string {
  switch (path) {
    case "connectorId": return "Choose a connector.";
    case "tool": return "Choose the tool to check.";
    case "pollMinutes": return `Check at least every ${ROUTINE_MINIMUM_INTERVAL_MINUTES} minutes and at most once a day.`;
    case "select": return "The JSONata expression is too long.";
    case "idField": return "The id field name is too long.";
    default: return draft.connectorId ? "Check the connector settings." : "Choose a connector.";
  }
}

/** The connector-poll trigger the draft describes, checked against the shared contract so an editor never offers to save one main would refuse. */
export function connectorPollFromDraft(draft: RoutineConnectorPollDraft): ConnectorPollDraftResult {
  const args = parseConnectorToolArgs(draft.toolArgs);
  if (!args.ok) return args;
  const select = draft.select.trim();
  const idField = draft.idField.trim();
  const parsed = connectorPollTriggerSchema.safeParse({ kind: "connector-poll", connectorId: draft.connectorId, tool: draft.tool.trim(), args: args.args,
    ...(select ? { select } : {}), ...(idField ? { idField } : {}), pollMinutes: draft.pollMinutes });
  return parsed.success ? { ok: true, trigger: parsed.data } : { ok: false, error: connectorPollProblem(draft, parsed.error.issues[0]?.path[0]) };
}
