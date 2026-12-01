import { useCallback, useEffect, useState } from "react";
import type { ForgeWorkflowRunDetail } from "@shared/appTypes";
import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import { readStoredGithubToken, readStoredGitlabHost, readStoredGitlabToken } from "@/components/app/logic/appPersistence";
import { forgeWorkflowRunHasInFlightItems } from "@/components/app/logic/formatForgeWorkflowRunTiming";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { ForgeWorkflowRunDetailState } from "@/components/app/types/forge-items/workflowRun.types";

const LIVE_RUN_POLL_MS = 10_000;

/** Loads one CI run; reloads keep the current detail on screen, and while work is in flight a clock ticks and the run re-fetches. */
export function useForgeWorkflowRunDetail(projectId: string, runId: number): ForgeWorkflowRunDetailState {
  const [detail, setDetail] = useState<ForgeWorkflowRunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setDetail(null);
  }, [projectId, runId]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setErrorMessage(null);
    void noraIntegrationClient
      .getForgeWorkflowRunDetail(projectId, runId, {
        githubToken: readStoredGithubToken(),
        gitlabToken: readStoredGitlabToken(),
        gitlabHost: readStoredGitlabHost()
      })
      .then((next) => {
        if (mounted) setDetail(next);
      })
      .catch((error: unknown) => {
        if (mounted) setErrorMessage(readIpcErrorMessage(error, "Unable to load this run."));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [projectId, runId, revision]);

  const inFlight = detail ? forgeWorkflowRunHasInFlightItems(detail) : false;
  useEffect(() => {
    if (!inFlight) return;
    setNowMs(Date.now());
    const clock = window.setInterval(() => setNowMs(Date.now()), 1000);
    const poll = window.setInterval(() => setRevision((current) => current + 1), LIVE_RUN_POLL_MS);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(poll);
    };
  }, [inFlight]);

  const reload = useCallback(() => setRevision((current) => current + 1), []);

  return { detail, loading, errorMessage, nowMs, reload };
}
