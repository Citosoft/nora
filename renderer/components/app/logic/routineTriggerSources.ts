import { availableConnectors } from "@shared/connectors/access";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { Routine, RoutineTrigger } from "@shared/types/bots/routines.types";
import type { Connector } from "@shared/types/connectors/connectors.types";

/** Connectors a routine may poll: the enabled ones this bot has opted into and may use in the routine's workspace. */
export function routinePollConnectors(connectors: readonly Connector[], bot: Pick<BotDefinition, "id" | "connectorIds">, workspaceId: string): Connector[] {
  return availableConnectors(connectors, { workspaceId, botId: bot.id }, bot.connectorIds ?? []);
}

/** Whether following `start`'s chain of source routines reaches `target`. */
function chainsTo(routines: readonly Routine[], start: Routine, target: string): boolean {
  const seen = new Set<string>();
  let cursor: Routine | undefined = start;
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === target) return true;
    seen.add(cursor.id);
    const trigger: RoutineTrigger | undefined = cursor.trigger;
    cursor = trigger?.kind === "after-routine" ? routines.find((routine) => routine.id === trigger.sourceRoutineId) : undefined;
  }
  return false;
}

/** Routines the edited one may run after: never itself, and never one that already runs after it, which would loop. */
export function routineChainSources(routines: readonly Routine[], editingId: string | null): Routine[] {
  return editingId ? routines.filter((routine) => !chainsTo(routines, routine, editingId)) : [...routines];
}
