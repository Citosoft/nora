import { useMemo } from "react";
import { useExperience } from "@/components/app/hooks/useExperience";
import { useActiveRemoteHost } from "@/components/app/hooks/useRemoteRuntimes";
import { computerFeatures } from "@/components/app/logic/remote-runtimes/features";
import type { WorkspaceComputer } from "@/components/app/types/remoteRuntimes.types";

/** The computer the workspace on screen is on. The window's sidebar, center, tabs and columns all follow it. */
export function useWorkspaceComputer(): WorkspaceComputer {
  const host = useActiveRemoteHost();
  const experience = useExperience();
  const runtime = host?.runtime;
  const features = useMemo(() => computerFeatures(runtime ? { runtime } : null, experience), [runtime, experience]);
  return { host, features };
}
