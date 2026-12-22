import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { Preferences } from "@/types/preferences.types";

/** The computer the app opens on: the chosen one, else the last one used, else the first linked. */
export function launchRuntime(runtimes: readonly RuntimeDirectoryEntry[], preferences: Pick<Preferences, "defaultRuntimeId" | "lastRuntimeId">): RuntimeDirectoryEntry | null {
  const find = (id: string | null): RuntimeDirectoryEntry | undefined => id ? runtimes.find((runtime) => runtime.installationId === id) : undefined;
  return find(preferences.defaultRuntimeId) ?? find(preferences.lastRuntimeId) ?? runtimes[0] ?? null;
}
