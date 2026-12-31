import { useMemo } from "react";
import { useExperience } from "@/components/app/hooks/useExperience";
import { useRemoteBench } from "@/components/app/hooks/useRemoteBench";
import { useRemoteRuntimes, useRemoteRuntimesStore, useSelectedRemoteHost } from "@/components/app/hooks/useRemoteRuntimes";
import { remoteTools } from "@/components/app/logic/remote-runtimes/features";
import type { RemoteToolSelection } from "@/components/app/types/remoteWorkbench.types";

/** The rail's tools while another computer's workspace is chosen; null while this computer's is. */
export function useRemoteTools(): RemoteToolSelection | null {
  const host = useSelectedRemoteHost();
  const remote = useRemoteBench(host);
  const experience = useExperience();
  const onScreen = useRemoteRuntimes().activeId !== null;
  const { uncover } = useRemoteRuntimesStore();
  return useMemo(() => {
    if (!host) return null;
    const tools = remoteTools(host, experience);
    return {
      tools, onScreen, active: onScreen ? remote?.bench.tool ?? null : null,
      select(tool) {
        if (tool !== null && !tools.includes(tool)) return;
        if (remote) remote.workbench.showTool(remote.workspaceId, tool);
        uncover();
      }
    };
  }, [host, remote, experience, onScreen, uncover]);
}
