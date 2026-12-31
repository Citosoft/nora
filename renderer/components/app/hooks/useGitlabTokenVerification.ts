import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import type {
  GitlabTokenVerificationState,
  UseGitlabTokenVerificationArgs,
  UseGitlabTokenVerificationResult
} from "@/components/app/types/gitlabTokenVerification.types";
import { resolveGitlabHost } from "@shared/forgeHost";
import { useCallback, useEffect, useRef, useState } from "react";

const VERIFY_DEBOUNCE_MS = 350;

export function useGitlabTokenVerification({
  gitlabToken,
  gitlabHost,
  projectId,
  onAccountLabelResolved
}: UseGitlabTokenVerificationArgs): UseGitlabTokenVerificationResult {
  const [verification, setVerification] = useState<GitlabTokenVerificationState>(() =>
    gitlabToken.trim() ? { status: "checking" } : { status: "idle" }
  );
  const [attempt, setAttempt] = useState(0);
  const isFirstRunRef = useRef(true);
  const lastAttemptRef = useRef(0);
  const onAccountLabelResolvedRef = useRef(onAccountLabelResolved);
  onAccountLabelResolvedRef.current = onAccountLabelResolved;

  const retry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    const trimmedToken = gitlabToken.trim();
    if (!trimmedToken) {
      isFirstRunRef.current = false;
      setVerification({ status: "idle" });
      return;
    }

    const immediate = isFirstRunRef.current || attempt !== lastAttemptRef.current;
    isFirstRunRef.current = false;
    lastAttemptRef.current = attempt;

    let cancelled = false;
    setVerification({ status: "checking" });

    const runVerification = () => {
      void noraIntegrationClient.verifyGitlabToken({
        gitlabToken: trimmedToken,
        gitlabHost,
        projectId
      }).then((result) => {
        if (cancelled) {
          return;
        }
        setVerification(result);
        if (result.status === "valid") {
          onAccountLabelResolvedRef.current(result.accountLabel);
        } else if (result.status === "expired" || result.status === "invalid") {
          onAccountLabelResolvedRef.current(null);
        }
      }).catch(() => {
        if (cancelled) {
          return;
        }
        const host = resolveGitlabHost(gitlabHost);
        setVerification({
          status: "unreachable",
          host,
          message: `Couldn't verify your GitLab token on ${host}. Try again later.`
        });
      });
    };

    if (immediate) {
      runVerification();
      return () => {
        cancelled = true;
      };
    }

    const timer = window.setTimeout(runVerification, VERIFY_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [gitlabToken, gitlabHost, projectId, attempt]);

  return { verification, retry };
}
