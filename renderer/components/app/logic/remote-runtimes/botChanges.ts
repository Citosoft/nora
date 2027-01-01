import type { PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";
import type { BotDefinitionsRequest } from "@shared/types/remote-access/botDefinitions.types";
import { NORA_PLUS_NAME } from "@shared/remote-access/plan";
import { remoteHostStatus } from "./hosts";
import type { RemoteHostIdentity, RemoteHostReading } from "@/components/app/types/remoteRuntimes.types";

/** The request that makes a bot change on the computer that has the bot; null for settings that cannot be changed from here. */
export function remoteBotChange(request: PersonalizationRequest): BotDefinitionsRequest | null {
  switch (request.kind) {
    case "save-bot": return { kind: "save", bot: request.bot, previousScope: request.previousScope, seedBootstrap: request.seedBootstrap ?? false,
      ...(request.initialRoutines?.length ? { initialRoutines: request.initialRoutines } : {}) };
    case "delete-bot": return { kind: "delete", botId: request.botId, scope: request.scope };
    default: return null;
  }
}

/** Why a computer's bots cannot be changed from here right now; null when they can, or when they are this computer's own. */
export function botChangeProblem(remote: RemoteHostIdentity | null): string | null {
  if (!remote) return null;
  if (remote.connection.status !== "online") return `${remote.name} is not connected, so its bots can't be changed right now.`;
  return remote.offers.bots ? null : `Update Nora on ${remote.name} to create and change its bots from here.`;
}

/** Why a new bot cannot be made on a computer right now; null when it can. `serversEnded` is whether the plan no longer covers bots on servers. */
export function newBotProblem(remote: RemoteHostIdentity | null, serversEnded: boolean): string | null {
  return botChangeProblem(remote) ?? (serversEnded && remote?.environment === "server" ? `Creating bots on servers needs ${NORA_PLUS_NAME}.` : null);
}

/** The same, short enough to sit beside the computer's name. */
export function botDeviceProblem(host: RemoteHostReading, serversEnded: boolean): string | null {
  return remoteHostStatus(host)?.label ?? (botChangeProblem(host.runtime) ? "Needs an update" : newBotProblem(host.runtime, serversEnded) ? `Needs ${NORA_PLUS_NAME}` : null);
}
