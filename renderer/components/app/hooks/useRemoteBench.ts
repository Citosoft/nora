import { useMemo, useSyncExternalStore } from "react";
import { useRemoteFocusedWorkspace } from "@/components/app/hooks/useRemoteFocusedWorkspace";
import { isRemoteOnline } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import type { RemoteWorkspaceBench } from "@/components/app/types/remoteWorkbench.types";

const ignore = (): (() => void) => () => {};

/** The files, Git state and terminals open in the workspace on screen from another computer; null without one. */
export function useRemoteBench(host: RemoteHost | null): RemoteWorkspaceBench | null {
  const workspaceId = useRemoteFocusedWorkspace(host)?.id ?? null;
  const workbench = host?.content?.workbench ?? null;
  const bench = useSyncExternalStore(workbench?.subscribe ?? ignore, () => workbench && workspaceId ? workbench.snapshot(workspaceId) : null);
  const runtimeId = host?.runtime.runtimeId ?? null;
  const online = host !== null && isRemoteOnline(host.runtime);
  return useMemo(() => runtimeId && workspaceId && workbench && bench ? { runtimeId, workspaceId, workbench, bench, online } : null,
    [runtimeId, workspaceId, workbench, bench, online]);
}
