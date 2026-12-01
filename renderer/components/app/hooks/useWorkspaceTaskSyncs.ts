import { useCallback, useEffect, useMemo, useState } from "react";
import { taskImportClient } from "@/components/app/clients/taskImportClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { WorkspaceTaskSyncState } from "@/components/app/types/tasks/importDialog.types";
import type { TaskImportRequest } from "@shared/ipc/types/taskImportGateway.types";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";

/** Loads direct-MCP repeatable task import sources for one workspace project and stays live on main broadcasts. */
export function useWorkspaceTaskSyncs(projectId: string | null): WorkspaceTaskSyncState {
  const [sources, setSources] = useState<readonly TaskImportSource[]>([]);
  const [loading, setLoading] = useState(Boolean(projectId));
  const [busySourceId, setBusySourceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) {
      setSources([]);
      setLoading(false);
      setError(null);
      return;
    }

    let current = true;
    setLoading(true);
    void taskImportClient
      .request({ kind: "list", projectId })
      .then((reply) => {
        if (current && reply.kind === "sources") {
          setSources(reply.sources);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (current) {
          setError(readIpcErrorMessage(cause, "Could not load automated task imports."));
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });

    const unsubscribe = taskImportClient.onChanged((allSources) => {
      if (!current) return;
      setSources(allSources.filter((source) => source.projectId === projectId));
    });

    return () => {
      current = false;
      unsubscribe();
    };
  }, [projectId]);

  const act = useCallback(async (id: string, request: TaskImportRequest): Promise<void> => {
    setBusySourceId(id);
    setError(null);
    try {
      const reply = await taskImportClient.request(request);
      if (reply.kind === "sources") {
        setSources(reply.sources);
      }
    } catch (cause: unknown) {
      setError(readIpcErrorMessage(cause, "Could not update the task import source."));
    } finally {
      setBusySourceId((current) => (current === id ? null : current));
    }
  }, []);

  const runNow = useCallback((id: string) => act(id, { kind: "run", id }), [act]);
  const setEnabled = useCallback((id: string, enabled: boolean) => act(id, { kind: "set-enabled", id, enabled }), [act]);
  const remove = useCallback((id: string) => act(id, { kind: "remove", id }), [act]);

  return useMemo<WorkspaceTaskSyncState>(
    () => ({ sources, loading, busySourceId, error, runNow, setEnabled, remove }),
    [busySourceId, error, loading, remove, runNow, setEnabled, sources]
  );
}
