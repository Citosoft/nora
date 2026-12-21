import type { LoopDefinition, LoopRun } from "@shared/appTypes";
import type { LoopTriggerStatus } from "@shared/types/loopTrigger.types";
import type { UseWorkspaceLoopsResult } from "@/components/app/types/useWorkspaceLoops.types";
import { noraLoopClient } from "@/components/app/clients/noraLoopClient";
import { useCallback, useEffect, useState } from "react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

function upsertById<T extends { id: string }>(values: T[], next: T): T[] {
  return [next, ...values.filter((value) => value.id !== next.id)];
}

export function useWorkspaceLoops(projectId: string): UseWorkspaceLoopsResult {
  const [definitions, setDefinitions] = useState<LoopDefinition[]>([]);
  const [runs, setRuns] = useState<LoopRun[]>([]);
  const [triggerStatuses, setTriggerStatuses] = useState<Record<string, LoopTriggerStatus>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const [nextDefinitions, nextRuns, nextStatuses] = await Promise.all([
        noraLoopClient.listLoopDefinitions(projectId),
        noraLoopClient.listLoopRuns(projectId),
        noraLoopClient.listLoopTriggerStatuses(projectId)
      ]);
      setDefinitions(nextDefinitions);
      setRuns(nextRuns);
      setTriggerStatuses(Object.fromEntries(nextStatuses.map((status) => [status.definitionId, status])));
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(readIpcErrorMessage(error, "Unable to load workflows."));
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
    const stopRuns = noraLoopClient.onLoopRunChanged((run) => {
      if (run.projectId === projectId) {
        setRuns((current) => upsertById(current, run));
      }
    });
    // Nora's tools can save workflows too, so saved definitions arrive here as well as from the designer.
    const stopDefinitions = noraLoopClient.onLoopDefinitionChanged((definition) => {
      if (definition.projectId === projectId) {
        setDefinitions((current) => upsertById(current, definition));
      }
    });
    const stopStatuses = noraLoopClient.onLoopTriggerStatusChanged((status) => {
      if (status.projectId === projectId) setTriggerStatuses((current) => ({ ...current, [status.definitionId]: status }));
    });
    return () => { stopRuns(); stopDefinitions(); stopStatuses(); };
  }, [projectId, refresh]);

  return {
    definitions,
    runs,
    triggerStatuses,
    isLoading,
    errorMessage,
    refresh,
    upsertDefinition: (definition) => setDefinitions((current) => upsertById(current, definition)),
    removeDefinition: async (definitionId) => {
      try {
        await noraLoopClient.deleteLoopDefinition(projectId, definitionId);
        setDefinitions((current) => current.filter((definition) => definition.id !== definitionId));
        setErrorMessage(null);
      } catch (error) {
        setErrorMessage(readIpcErrorMessage(error, "Unable to delete the workflow definition."));
      }
    },
    upsertRun: (run) => setRuns((current) => upsertById(current, run)),
    removeRun: async (runId) => {
      try {
        await noraLoopClient.deleteLoopRun(projectId, runId);
        setRuns((current) => current.filter((run) => run.id !== runId));
        setErrorMessage(null);
        return true;
      } catch (error) {
        setErrorMessage(readIpcErrorMessage(error, "Unable to delete the workflow run."));
        return false;
      }
    }
  };
}
