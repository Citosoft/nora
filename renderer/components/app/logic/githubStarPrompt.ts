import type {
  GitHubStarPromptOutcome,
  GitHubStarPromptState,
  GitHubStarPromptStorage,
  GitHubStarPromptToast,
  GitHubStarPromptToastHandlers,
  ShowGitHubStarPromptPreviewToastArgs,
  ShowGitHubStarPromptToastArgs
} from "@/components/app/types/githubStarPrompt.types";
import { APP_REPOSITORY_URL, APP_SHORT_NAME } from "@shared/appMeta";

export const GITHUB_STAR_PROMPT_STORAGE_KEY = "nora-github-star-prompt";

/**
 * Sustained-use threshold before inviting the user to star Nora on GitHub:
 * - At least 3 distinct local calendar days of active use, AND
 * - At least 60 minutes of cumulative active foreground usage (window visible and focused).
 *
 * Requiring both multi-day return visits and meaningful foreground time avoids prompting during
 * initial setup, brief trials, or when the app is left idle in the background.
 */
export const GITHUB_STAR_PROMPT_MIN_ACTIVE_DAYS = 3;
export const GITHUB_STAR_PROMPT_MIN_ACTIVE_MS = 60 * 60 * 1_000;

/** Sampling interval for foreground usage tracking (1 minute). */
export const GITHUB_STAR_PROMPT_TICK_MS = 60_000;

/** Upper bound on a single tick delta so OS sleep or suspend cannot inflate accumulated usage. */
export const GITHUB_STAR_PROMPT_MAX_TICK_MS = 2 * GITHUB_STAR_PROMPT_TICK_MS;

export const GITHUB_STAR_PROMPT_TITLE = "Enjoying Nora?";
export const GITHUB_STAR_PROMPT_DESCRIPTION = "Give us a star on GitHub to let us know.";
export const GITHUB_STAR_PROMPT_ACTION_LABEL = "Star on GitHub";

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function resolveStorage(storage?: GitHubStarPromptStorage | null): GitHubStarPromptStorage | null {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function formatLocalDayKey(timestampMs: number): string {
  const date = new Date(timestampMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createDefaultGitHubStarPromptState(): GitHubStarPromptState {
  return {
    activeUsageMs: 0,
    activeDays: [],
    outcome: null,
    resolvedAtMs: null
  };
}

function isOutcome(value: unknown): value is GitHubStarPromptOutcome {
  return value === "dismissed" || value === "starred";
}

export function parseGitHubStarPromptState(raw: string | null): GitHubStarPromptState {
  if (!raw) {
    return createDefaultGitHubStarPromptState();
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return createDefaultGitHubStarPromptState();
    }

    const record = parsed as Record<string, unknown>;
    const activeUsageMs =
      typeof record.activeUsageMs === "number" && Number.isFinite(record.activeUsageMs) && record.activeUsageMs >= 0
        ? Math.floor(record.activeUsageMs)
        : 0;

    const rawDays = Array.isArray(record.activeDays) ? record.activeDays : [];
    const activeDays: string[] = [];
    const seenDays = new Set<string>();
    for (const entry of rawDays) {
      if (typeof entry !== "string" || !DAY_KEY_PATTERN.test(entry) || seenDays.has(entry)) {
        continue;
      }
      seenDays.add(entry);
      activeDays.push(entry);
      if (activeDays.length >= GITHUB_STAR_PROMPT_MIN_ACTIVE_DAYS) {
        break;
      }
    }

    const outcome = isOutcome(record.outcome) ? record.outcome : null;
    const resolvedAtMs =
      outcome !== null &&
      typeof record.resolvedAtMs === "number" &&
      Number.isFinite(record.resolvedAtMs) &&
      record.resolvedAtMs >= 0
        ? Math.floor(record.resolvedAtMs)
        : null;

    return {
      activeUsageMs,
      activeDays,
      outcome,
      resolvedAtMs
    };
  } catch {
    return createDefaultGitHubStarPromptState();
  }
}

export function readGitHubStarPromptState(storage?: GitHubStarPromptStorage | null): GitHubStarPromptState {
  const target = resolveStorage(storage);
  if (!target) {
    return createDefaultGitHubStarPromptState();
  }
  try {
    return parseGitHubStarPromptState(target.getItem(GITHUB_STAR_PROMPT_STORAGE_KEY));
  } catch {
    return createDefaultGitHubStarPromptState();
  }
}

export function writeGitHubStarPromptState(
  state: GitHubStarPromptState,
  storage?: GitHubStarPromptStorage | null
): void {
  const target = resolveStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(GITHUB_STAR_PROMPT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures so prompt tracking never disrupts the workspace.
  }
}

/**
 * Adds a bounded active-foreground usage delta and records the local calendar day.
 * Once the prompt has been dismissed or acted on, state is frozen and no longer updated.
 */
export function recordActiveUsageTick(
  state: GitHubStarPromptState,
  elapsedMs: number,
  nowMs: number
): GitHubStarPromptState {
  if (state.outcome !== null) {
    return state;
  }
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || !Number.isFinite(nowMs)) {
    return state;
  }

  const clampedDelta = Math.min(Math.floor(elapsedMs), GITHUB_STAR_PROMPT_MAX_TICK_MS);
  if (clampedDelta <= 0) {
    return state;
  }

  const dayKey = formatLocalDayKey(nowMs);
  const shouldAppendDay =
    state.activeDays.length < GITHUB_STAR_PROMPT_MIN_ACTIVE_DAYS && !state.activeDays.includes(dayKey);
  const activeDays = shouldAppendDay ? [...state.activeDays, dayKey] : state.activeDays;

  return {
    ...state,
    activeUsageMs: state.activeUsageMs + clampedDelta,
    activeDays
  };
}

export function shouldShowGitHubStarPrompt(state: GitHubStarPromptState): boolean {
  return (
    state.outcome === null &&
    state.activeDays.length >= GITHUB_STAR_PROMPT_MIN_ACTIVE_DAYS &&
    state.activeUsageMs >= GITHUB_STAR_PROMPT_MIN_ACTIVE_MS
  );
}

/**
 * Marks the prompt as permanently resolved so it is not shown again.
 * A `"starred"` outcome is preserved even if a late dismiss event arrives afterwards.
 */
export function resolveGitHubStarPromptState(
  state: GitHubStarPromptState,
  outcome: GitHubStarPromptOutcome,
  nowMs: number
): GitHubStarPromptState {
  if (state.outcome === "starred" && outcome === "dismissed") {
    return state;
  }
  return {
    ...state,
    outcome,
    resolvedAtMs: Number.isFinite(nowMs) && nowMs >= 0 ? Math.floor(nowMs) : state.resolvedAtMs
  };
}

export function markGitHubStarPromptResolved(
  outcome: GitHubStarPromptOutcome,
  nowMs: number = Date.now(),
  storage?: GitHubStarPromptStorage | null
): GitHubStarPromptState {
  const current = readGitHubStarPromptState(storage);
  const next = resolveGitHubStarPromptState(current, outcome, nowMs);
  if (next !== current) {
    writeGitHubStarPromptState(next, storage);
  }
  return next;
}

export function buildGitHubStarPromptToast({
  onStar,
  onDismiss
}: GitHubStarPromptToastHandlers): GitHubStarPromptToast {
  return {
    title: GITHUB_STAR_PROMPT_TITLE,
    description: GITHUB_STAR_PROMPT_DESCRIPTION,
    variant: "info",
    placement: "bottom-right",
    density: "comfortable",
    icon: { kind: "app-mark", label: APP_SHORT_NAME },
    dismissLabel: "Dismiss",
    durationMs: Infinity,
    primaryAction: {
      label: GITHUB_STAR_PROMPT_ACTION_LABEL,
      icon: "star",
      onClick: onStar
    },
    onDismissed: () => {
      onDismiss();
    }
  };
}

function openGitHubRepository(openExternalUrl: (url: string) => Promise<void>): void {
  void Promise.resolve()
    .then(() => openExternalUrl(APP_REPOSITORY_URL))
    .catch((error: unknown) => {
      console.warn("[nora renderer] failed to open GitHub repository URL", error);
    });
}

/**
 * Shows the GitHub star prompt toast immediately without checking or mutating persisted usage
 * state, for previewing the toast in Developer settings.
 */
export function showGitHubStarPromptPreviewToast({
  showToast,
  dismissToast,
  openExternalUrl
}: ShowGitHubStarPromptPreviewToastArgs): number {
  let activeToastId: number | null = null;
  activeToastId = showToast(
    buildGitHubStarPromptToast({
      onStar: () => {
        if (activeToastId !== null) {
          const idToDismiss = activeToastId;
          activeToastId = null;
          dismissToast(idToDismiss);
        }
        openGitHubRepository(openExternalUrl);
      },
      onDismiss: () => {
        activeToastId = null;
      }
    })
  );
  return activeToastId;
}

/**
 * Shows the GitHub star prompt toast when the persisted state satisfies the sustained-use
 * threshold and has not been resolved. Acting on or dismissing the toast persists the outcome so
 * subsequent calls stay hidden.
 */
export function showGitHubStarPromptToast({
  showToast,
  dismissToast,
  openExternalUrl,
  storage,
  now = () => Date.now(),
  onResolved
}: ShowGitHubStarPromptToastArgs): number | null {
  const current = readGitHubStarPromptState(storage);
  if (!shouldShowGitHubStarPrompt(current)) {
    return null;
  }

  let activeToastId: number | null = null;
  activeToastId = showToast(
    buildGitHubStarPromptToast({
      onStar: () => {
        markGitHubStarPromptResolved("starred", now(), storage);
        if (activeToastId !== null) {
          const idToDismiss = activeToastId;
          activeToastId = null;
          dismissToast(idToDismiss);
        }
        onResolved?.("starred");
        openGitHubRepository(openExternalUrl);
      },
      onDismiss: () => {
        activeToastId = null;
        markGitHubStarPromptResolved("dismissed", now(), storage);
        onResolved?.("dismissed");
      }
    })
  );

  return activeToastId;
}
