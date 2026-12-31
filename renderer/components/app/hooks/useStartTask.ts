import { useCallback, useRef, useState } from "react";
import { useAppMainCenterContent } from "@/components/app/context/appMainCenterContentContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import type { StartTaskTarget, UseStartTaskResult } from "@/components/app/types/tasks/startTask.types";

/** Starts a single workspace task in a new thread while guarding against concurrent launches. */
export function useStartTask(projectId: string): UseStartTaskResult {
  const { taskCenterProps } = useAppMainCenterContent();
  const snapshot = useCanonicalAppSnapshot();
  const [startingTaskPath, setStartingTaskPath] = useState<string | null>(null);
  const startingRef = useRef(false);

  const project =
    snapshot?.project?.id === projectId
      ? snapshot.project
      : snapshot?.workspaces.find((workspace) => workspace.project.id === projectId)?.project ?? null;

  const startTask = useCallback(async (task: StartTaskTarget): Promise<void> => {
    if (startingRef.current) {
      return;
    }
    if (!project) {
      throw new Error("This workspace's project is not loaded yet.");
    }
    startingRef.current = true;
    setStartingTaskPath(task.path);
    try {
      await taskCenterProps.onStartTaskThreads([
        {
          projectId,
          projectName: project.name,
          projectRootPath: project.rootPath,
          path: task.path,
          title: task.title
        }
      ]);
    } finally {
      startingRef.current = false;
      setStartingTaskPath(null);
    }
  }, [project, projectId, taskCenterProps.onStartTaskThreads]);

  return { startingTaskPath, startTask };
}
