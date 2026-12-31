import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import {
  GITHUB_STAR_PROMPT_TICK_MS,
  readGitHubStarPromptState,
  recordActiveUsageTick,
  shouldShowGitHubStarPrompt,
  showGitHubStarPromptToast,
  writeGitHubStarPromptState
} from "@/components/app/logic/githubStarPrompt";
import type { UseGitHubStarPromptArgs } from "@/components/app/types/githubStarPrompt.types";
import { useEffect, useRef } from "react";

function isWindowActive(): boolean {
  return document.visibilityState === "visible" && document.hasFocus();
}

/**
 * Tracks active foreground usage of Nora and shows a one-time dismissible toast inviting the user
 * to star the repository once the sustained-use threshold (3 distinct active days and 60 minutes
 * of active foreground time) is reached.
 */
export function useGitHubStarPrompt({
  showToast,
  dismissToast,
  openExternalUrl
}: UseGitHubStarPromptArgs): void {
  const latestRef = useRef({ showToast, dismissToast, openExternalUrl });
  latestRef.current = { showToast, dismissToast, openExternalUrl };

  useEffect(() => {
    if (readGitHubStarPromptState().outcome !== null) {
      return;
    }

    let stopped = false;
    let activeToastId: number | null = null;
    let activeSegmentStartedAtMs: number | null = isWindowActive() ? Date.now() : null;
    let intervalId: number | null = null;

    const handleActiveChange = (): void => {
      if (stopped) {
        return;
      }
      if (isWindowActive()) {
        if (activeSegmentStartedAtMs === null) {
          activeSegmentStartedAtMs = Date.now();
        }
        return;
      }
      flushActiveSegment(Date.now(), false);
      activeSegmentStartedAtMs = null;
    };

    const handleBlur = (): void => {
      if (stopped) {
        return;
      }
      flushActiveSegment(Date.now(), false);
      activeSegmentStartedAtMs = null;
    };

    const handleBeforeUnload = (): void => {
      flushActiveSegment(Date.now(), false);
    };

    const stopTracking = (): void => {
      if (stopped) {
        return;
      }
      stopped = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      window.removeEventListener("focus", handleActiveChange);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleActiveChange);
    };

    const flushActiveSegment = (nowMs: number, allowPrompt: boolean): void => {
      if (stopped || activeSegmentStartedAtMs === null) {
        return;
      }
      const elapsedMs = nowMs - activeSegmentStartedAtMs;
      activeSegmentStartedAtMs = isWindowActive() ? nowMs : null;

      const current = readGitHubStarPromptState();
      if (current.outcome !== null) {
        stopTracking();
        return;
      }

      const next = recordActiveUsageTick(current, elapsedMs, nowMs);
      if (next !== current) {
        writeGitHubStarPromptState(next);
      }

      if (allowPrompt && activeToastId === null && shouldShowGitHubStarPrompt(next)) {
        activeToastId = showGitHubStarPromptToast({
          showToast: (toast) => latestRef.current.showToast(toast),
          dismissToast: (toastId) => latestRef.current.dismissToast(toastId),
          openExternalUrl: (url) => (latestRef.current.openExternalUrl ?? noraSystemClient.openExternalUrl)(url),
          onResolved: () => {
            activeToastId = null;
            stopTracking();
          }
        });
      }
    };

    window.addEventListener("focus", handleActiveChange);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleActiveChange);

    intervalId = window.setInterval(() => {
      if (stopped) {
        return;
      }
      if (!isWindowActive()) {
        activeSegmentStartedAtMs = null;
        return;
      }
      if (activeSegmentStartedAtMs === null) {
        activeSegmentStartedAtMs = Date.now();
        return;
      }
      flushActiveSegment(Date.now(), true);
    }, GITHUB_STAR_PROMPT_TICK_MS);

    return () => {
      flushActiveSegment(Date.now(), false);
      stopTracking();
    };
  }, []);
}
