import type { ServerAddresses } from "@main/types/remote-runtimes/serverSetup.types";
import { isNewerVersion } from "@shared/semanticVersion";
import type { RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { ServerUpdate } from "@shared/types/remote-access/remoteRuntimes.types";

/** The update this app can give a server; null for desktops, which update themselves, and servers already as new as it. */
export function serverUpdate(entry: RuntimeDirectoryEntry, { info }: RuntimeSessionSnapshot, version: string, addresses: Pick<ServerAddresses, "get">): ServerUpdate | null {
  if (entry.environment !== "server" || info.status !== "ready" || !isNewerVersion(info.value.runtimeVersion, version)) return null;
  return { from: info.value.runtimeVersion, to: version, target: addresses.get(entry.installationId) };
}
