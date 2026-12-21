import { availableConnectors } from "@shared/connectors/access";
import type { LoopDefinition } from "@shared/types/loop.types";
import type { Connector } from "@shared/types/connectors/connectors.types";

/** Connectors a workflow may poll: the enabled ones its workspace allows. A poll runs without a bot, so only bot-agnostic access admits it. */
export function workflowPollConnectors(connectors: readonly Connector[], workspaceId: string): Connector[] {
  return availableConnectors(connectors, { workspaceId, botId: null });
}

/** Whether following `start`'s chain of source workflows reaches `target`. */
function chainsTo(definitions: readonly LoopDefinition[], start: LoopDefinition, target: string): boolean {
  const seen = new Set<string>();
  let cursor: LoopDefinition | undefined = start;
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === target) return true;
    seen.add(cursor.id);
    const { trigger }: LoopDefinition = cursor;
    cursor = trigger.kind === "workflow-finished" ? definitions.find((definition) => definition.id === trigger.workflowId) : undefined;
  }
  return false;
}

/** Workflows the edited one may run after: never itself, and never one that already runs after it, which would loop. */
export function workflowChainSources(definitions: readonly LoopDefinition[], editingId: string): LoopDefinition[] {
  return definitions.filter((definition) => !chainsTo(definitions, definition, editingId));
}
