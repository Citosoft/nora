import { findEffectiveBot } from "@shared/bots/catalog";
import { isNoraChat, NORA_CHAT } from "@shared/bots/noraChat";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { Routine } from "@shared/types/bots/routines.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import { startingWorkspaces } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import type { RoutineOwner } from "@/components/app/types/botRoutines.types";
import type { RemoteHostIdentity } from "@/components/app/types/remoteRuntimes.types";

/** Why another computer's routines cannot be read or changed right now; null when they can, or when they are this computer's own. */
export function routinesProblem(remote: Pick<RemoteHostIdentity, "name" | "connection" | "offers"> | null): string | null {
  if (!remote) return null;
  if (remote.connection.status !== "online") return `${remote.name} is not connected, so its routines can't be read or changed right now.`;
  return remote.offers.routines ? null : `Update Nora on ${remote.name} to manage its routines from here.`;
}

/**
 * Where a routine may run: a workspace bot's own workspace, or any for a bot available everywhere. Another computer offers
 * only the workspaces work can start in, and the one the routine already uses.
 */
export function routineWorkspaces(owner: RoutineOwner, workspaces: readonly NativeWorkspace[], remote: boolean, usedId: string | null): readonly NativeWorkspace[] {
  const { scope } = owner;
  if (scope.kind === "workspace") return workspaces.filter((entry) => entry.id === scope.workspaceId);
  if (!remote) return workspaces;
  const offered = startingWorkspaces(workspaces);
  return workspaces.filter((entry) => entry.id === usedId || offered.includes(entry));
}

/** Who a routine belongs to on the computer it runs on; null when that bot is no longer there. */
export function routineOwner({ personalization, sharedBots }: Pick<NativeBoot, "personalization" | "sharedBots">, routine: Routine): RoutineOwner | null {
  return isNoraChat(routine.botId) ? NORA_CHAT : findEffectiveBot(personalization.bots, routine.workspaceId, sharedBots, routine.botId);
}
