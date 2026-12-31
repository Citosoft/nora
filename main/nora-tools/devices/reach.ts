import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import type { DeviceEndpoint, NoraDevicePort, ReachedDevice } from "@main/types/nora-tools/devices.types";
import type { BotConversationHost } from "@main/types/bots/conversations.types";
import type { RemoteRuntime } from "@shared/types/remote-access/remoteRuntimes.types";

type DeviceOptions = Pick<NoraToolOperationOptions, "boot" | "devices">;

export const NO_DEVICES = "This device is not connected to the user's other devices, so it can only use its own workspaces.";

export function deviceProblem({ connection }: Pick<RemoteRuntime, "connection">): string | null {
  switch (connection.status) {
    case "online": return null;
    case "connecting": return "still connecting";
    case "offline": case "blocked": return connection.message;
  }
}

/** A bot kept to some workspaces must not get around that by working on another computer. */
export function requireDeviceAccess(options: DeviceOptions, { bot }: Conversation): void {
  if (bot && !options.boot().personalization.bots?.global.some((entry) => entry.id === bot.botId)) {
    throw new Error(`${bot.name} is kept to certain workspaces on this device, so it cannot use other devices.`);
  }
}

function findDevice({ view }: NoraDevicePort, target: string): RemoteRuntime {
  const { runtimes } = view();
  const wanted = target.trim().replace(/^@/, "");
  const byId = runtimes.find((entry) => entry.runtimeId === wanted);
  if (byId) return byId;
  const named = runtimes.filter((entry) => entry.name.toLocaleLowerCase() === wanted.toLocaleLowerCase());
  if (named.length === 1) return named[0];
  const listed = (entries: readonly RemoteRuntime[]): string => entries.map((entry) => `${entry.name} (id ${entry.runtimeId})`).join(", ") || "none";
  if (named.length) throw new Error(`Several devices are called "${target}". Pass an id: ${listed(named)}.`);
  throw new Error(`No other device matches "${target}". Available: ${listed(runtimes)}. Leave device out to use this one.`);
}

/** The connected device a tool call names, by id or (case-insensitively) by name, with its workspaces, providers and bots. */
export async function reachDevice(options: DeviceOptions, target: string, caller: Conversation): Promise<ReachedDevice> {
  if (!options.devices) throw new Error(NO_DEVICES);
  requireDeviceAccess(options, caller);
  const runtime = findDevice(options.devices, target);
  const problem = deviceProblem(runtime);
  if (problem) throw new Error(`${runtime.name} cannot be used now: ${problem}`);
  const endpoint = options.devices.endpoint(runtime.runtimeId);
  if (!endpoint) throw new Error(`${runtime.name} is no longer on the user's account.`);
  return { runtime, endpoint, boot: await endpoint.boot() };
}

/** Another device's provider catalogs, in the shape this computer's own are read. */
export function deviceCatalogs(environmentId: string, endpoint: Pick<DeviceEndpoint, "read">): Pick<BotConversationHost, "catalog"> {
  return {
    async catalog(providerKind, instanceId, workspace) {
      const reply = await endpoint.read({ schemaVersion: 1, environmentId, kind: "catalog", providerKind, instanceId, workspace });
      if (reply.kind !== "catalog") throw new Error("The device sent an unexpected answer.");
      return reply.result;
    }
  };
}
