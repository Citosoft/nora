import { createContext, useMemo, useState, type ReactNode } from "react";
import type { CurrentRuntimeApi } from "@/types/tabs.types";
import { launchRuntime } from "@/state/launchRuntime";
import { usePreferences, usePreferencesLoaded } from "@/hooks/usePreferences";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";

export const CurrentRuntimeContext = createContext<CurrentRuntimeApi | null>(null);

/** Which computer the tabs are about: the one picked since the app opened, otherwise the one it launches on. */
export function CurrentRuntimeProvider({ children }: { children: ReactNode }) {
  const directory = useRuntimeDirectory();
  const { preferences } = usePreferences();
  const loaded = usePreferencesLoaded();
  const [picked, setPicked] = useState<string | null>(null);
  const runtimes = directory.state.status === "ready" && loaded ? directory.state.value.runtimes : null;
  const runtimeId = !runtimes ? null
    : runtimes.find((runtime) => runtime.installationId === picked)?.installationId ?? launchRuntime(runtimes, preferences)?.installationId ?? null;
  const value = useMemo<CurrentRuntimeApi>(() => ({ runtimeId, select: setPicked }), [runtimeId]);
  return <CurrentRuntimeContext.Provider value={value}>{children}</CurrentRuntimeContext.Provider>;
}
