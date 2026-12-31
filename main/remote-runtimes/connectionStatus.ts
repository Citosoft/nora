import type { RuntimeCapability } from "@shared/types/remote-access/runtimeApi.types";
import type { RemoteRuntime, RemoteRuntimeConnection } from "@shared/types/remote-access/remoteRuntimes.types";
import type { RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { RuntimeConnection } from "@main/types/remote-runtimes/service.types";
import { describeMismatch } from "./failures";

/** A new address answers only from parts of the relay at first, so failing to reach it does not mean the computer is off. */
const SETTLING_MS = 3 * 60_000;

function currentStatus(name: string, { info, infoRetry, connection }: RuntimeSessionSnapshot): RemoteRuntimeConnection {
  if (info.status === "error") return { status: infoRetry === "none" ? "blocked" : "offline", message: info.message };
  if (info.status === "loading") return { status: "connecting" };
  const mismatch = describeMismatch(name, info.value);
  if (mismatch) return { status: "blocked", message: mismatch };
  switch (connection.kind) {
    case "live":
    case "catching-up": return { status: "online" };
    case "idle": return { status: "connecting" };
    case "connecting": return connection.reason ? { status: "offline", message: connection.reason } : { status: "connecting" };
    case "waiting": return { status: "offline", message: connection.reason };
    case "stopped": return { status: "blocked", message: connection.message };
  }
}

/** One status for a computer, from its handshake and its live stream. */
export function connectionStatus({ name, registeredAt }: Pick<RuntimeDirectoryEntry, "name" | "registeredAt">, snapshot: RuntimeSessionSnapshot, now: number): RemoteRuntimeConnection {
  const status = currentStatus(name, snapshot);
  return status.status === "offline" && now - Date.parse(registeredAt) < SETTLING_MS ? { status: "connecting" } : status;
}

/** A server that is answering and can be told how long its bots may work. */
export function limitsBots({ entry, session }: Pick<RuntimeConnection, "entry" | "session">, now: number): boolean {
  const snapshot = session.getSnapshot();
  return entry.environment === "server" && connectionStatus(entry, snapshot, now).status === "online"
    && snapshot.info.status === "ready" && snapshot.info.value.capabilities.includes("bots.allowance");
}

/** Read from the last time it said, so its open files and terminals stay in place while it is briefly away. */
export function computerOffers({ info }: Pick<RuntimeSessionSnapshot, "info">): RemoteRuntime["offers"] {
  const offers = (capability: RuntimeCapability): boolean => info.status === "ready" && info.value.capabilities.includes(capability);
  return { files: offers("workspace.files"), terminals: offers("workspace.terminals"), bots: offers("bots.definitions"), routines: offers("routines.manage"), software: offers("software.update") };
}

export function runtimeVersion({ info }: Pick<RuntimeSessionSnapshot, "info">): string | null {
  return info.status === "ready" ? info.value.runtimeVersion : null;
}
