import { useEffect, useState } from "react";
import type { WorktreeBaseOptions } from "@shared/appTypes";
import { noraSessionClient } from "@/components/app/clients/noraSessionClient";
import type { WorktreeBaseChoice } from "@/components/app/types/worktreeCreation.types";

/** Loads the branches a worktree of the workspace can start from, and tracks the user's pick (null = the default). */
export function useWorktreeBases(projectId: string, enabled = true): WorktreeBaseChoice {
  const [options, setOptions] = useState<WorktreeBaseOptions | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setOptions(null); setPicked(null);
    void noraSessionClient.listWorktreeBases(projectId)
      .then((next) => { if (!cancelled) setOptions(next); })
      .catch(() => { if (!cancelled) setOptions({ branches: [], defaultBase: null }); });
    return () => { cancelled = true; };
  }, [projectId, enabled]);
  return { options, baseRef: picked, select: setPicked };
}
