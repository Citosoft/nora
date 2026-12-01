import { useCallback, useEffect, useState } from "react";
import type { ForgeWorkflowJobLog } from "@shared/appTypes";
import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import { readStoredGithubToken, readStoredGitlabHost, readStoredGitlabToken } from "@/components/app/logic/appPersistence";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { ForgeWorkflowJobLogState } from "@/components/app/types/forge-items/workflowRun.types";

const LIVE_LOG_POLL_MS = 5_000;

/** Loads a CI job's log; while the job is still in flight it re-fetches so the log follows along. */
export function useForgeWorkflowJobLog(projectId: string, jobId: string, live: boolean): ForgeWorkflowJobLogState {
  const [log, setLog] = useState<ForgeWorkflowJobLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    setLog(null);
  }, [projectId, jobId]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    void noraIntegrationClient
      .getForgeWorkflowJobLog(projectId, jobId, {
        githubToken: readStoredGithubToken(),
        gitlabToken: readStoredGitlabToken(),
        gitlabHost: readStoredGitlabHost()
      })
      .then((next) => {
        if (!mounted) return;
        setLog(next);
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (mounted) setErrorMessage(readIpcErrorMessage(error, "Unable to load this job's log."));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [projectId, jobId, revision]);

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setRevision((current) => current + 1), LIVE_LOG_POLL_MS);
    return () => window.clearInterval(id);
  }, [live]);

  const reload = useCallback(() => setRevision((current) => current + 1), []);

  return { log, loading, errorMessage, reload };
}
