import { createContext, useContext, useEffect, useMemo, type ReactElement, type ReactNode } from "react";
import { softwareClient } from "@/components/app/clients/softwareClient";
import { RemoteRuntimesContext } from "@/components/app/context/remoteRuntimesContext";
import { createSoftwareUpdatesStore } from "@/components/app/logic/software-updates/store";
import type { SoftwareUpdatesStore } from "@/components/app/types/softwareUpdates.types";

export const SoftwareUpdatesContext = createContext<SoftwareUpdatesStore | null>(null);

/** What every computer on the account runs, for the whole window. */
export function SoftwareUpdatesProvider({ children }: { children: ReactNode }): ReactElement {
  const remote = useContext(RemoteRuntimesContext);
  const store = useMemo(() => createSoftwareUpdatesStore({ client: softwareClient, remote,
    schedule(work, delayMs) { const timer = window.setTimeout(work, delayMs); return () => window.clearTimeout(timer); } }), [remote]);
  useEffect(() => store.start(), [store]);
  return <SoftwareUpdatesContext.Provider value={store}>{children}</SoftwareUpdatesContext.Provider>;
}
