import {
  buildGitHubStarPromptToast,
  createDefaultGitHubStarPromptState,
  GITHUB_STAR_PROMPT_ACTION_LABEL,
  GITHUB_STAR_PROMPT_DESCRIPTION,
  GITHUB_STAR_PROMPT_MAX_TICK_MS,
  GITHUB_STAR_PROMPT_MIN_ACTIVE_DAYS,
  GITHUB_STAR_PROMPT_MIN_ACTIVE_MS,
  GITHUB_STAR_PROMPT_STORAGE_KEY,
  GITHUB_STAR_PROMPT_TICK_MS,
  GITHUB_STAR_PROMPT_TITLE,
  markGitHubStarPromptResolved,
  parseGitHubStarPromptState,
  readGitHubStarPromptState,
  recordActiveUsageTick,
  resolveGitHubStarPromptState,
  shouldShowGitHubStarPrompt,
  showGitHubStarPromptPreviewToast,
  showGitHubStarPromptToast,
  writeGitHubStarPromptState
} from "@/components/app/logic/githubStarPrompt";
import type { AppToast } from "@/components/app/types/appToast.types";
import type { GitHubStarPromptStorage } from "@/components/app/types/githubStarPrompt.types";
import { APP_REPOSITORY_URL, APP_SHORT_NAME } from "@shared/appMeta";
import assert from "node:assert/strict";
import test from "node:test";

class MemoryStorage implements GitHubStarPromptStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.has(key) ? this.values.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
}

const dayTimestamp = (year: number, month: number, day: number, hour = 12): number =>
  new Date(year, month - 1, day, hour, 0, 0).getTime();

function accumulateMinutes(
  storage: MemoryStorage,
  minutes: number,
  startMs: number
): void {
  let state = readGitHubStarPromptState(storage);
  for (let i = 0; i < minutes; i += 1) {
    state = recordActiveUsageTick(state, GITHUB_STAR_PROMPT_TICK_MS, startMs + (i + 1) * GITHUB_STAR_PROMPT_TICK_MS);
  }
  writeGitHubStarPromptState(state, storage);
}

test("parseGitHubStarPromptState falls back safely on missing or corrupt storage values", () => {
  assert.deepEqual(parseGitHubStarPromptState(null), createDefaultGitHubStarPromptState());
  assert.deepEqual(parseGitHubStarPromptState("not-json"), createDefaultGitHubStarPromptState());
  assert.deepEqual(parseGitHubStarPromptState("[]"), createDefaultGitHubStarPromptState());
  assert.deepEqual(
    parseGitHubStarPromptState(JSON.stringify({
      activeUsageMs: -50,
      activeDays: ["2026-12-01", "invalid", "2026-12-01", 42],
      outcome: "unknown",
      resolvedAtMs: 123
    })),
    {
      activeUsageMs: 0,
      activeDays: ["2026-12-01"],
      outcome: null,
      resolvedAtMs: null
    }
  );
});

test("toast stays hidden until both the active-day and active-time thresholds are reached", () => {
  const storage = new MemoryStorage();
  const shown: Array<Omit<AppToast, "id">> = [];
  const tryShow = (): number | null =>
    showGitHubStarPromptToast({
      storage,
      showToast: (toast) => {
        shown.push(toast);
        return shown.length;
      },
      dismissToast: () => {},
      openExternalUrl: async () => {}
    });

  // Brand-new user: hidden.
  assert.equal(tryShow(), null);
  assert.equal(shown.length, 0);

  // Heavy usage on only 2 distinct days (70 minutes total > 60 min threshold): still hidden.
  accumulateMinutes(storage, 40, dayTimestamp(2026, 12, 1));
  accumulateMinutes(storage, 30, dayTimestamp(2026, 12, 2));
  assert.equal(readGitHubStarPromptState(storage).activeDays.length, 2);
  assert.equal(readGitHubStarPromptState(storage).activeUsageMs, 70 * 60_000);
  assert.equal(tryShow(), null);

  // Separate user with 3 distinct days but under 60 minutes total (59 minutes): still hidden.
  const shortSessions = new MemoryStorage();
  accumulateMinutes(shortSessions, 20, dayTimestamp(2026, 12, 1));
  accumulateMinutes(shortSessions, 20, dayTimestamp(2026, 12, 2));
  accumulateMinutes(shortSessions, 19, dayTimestamp(2026, 12, 3));
  assert.equal(readGitHubStarPromptState(shortSessions).activeDays.length, GITHUB_STAR_PROMPT_MIN_ACTIVE_DAYS);
  assert.equal(readGitHubStarPromptState(shortSessions).activeUsageMs, GITHUB_STAR_PROMPT_MIN_ACTIVE_MS - 60_000);
  assert.equal(shouldShowGitHubStarPrompt(readGitHubStarPromptState(shortSessions)), false);

  // One more minute on day 3 crosses both thresholds.
  accumulateMinutes(shortSessions, 1, dayTimestamp(2026, 12, 3, 13));
  assert.equal(shouldShowGitHubStarPrompt(readGitHubStarPromptState(shortSessions)), true);
});

test("recordActiveUsageTick clamps huge elapsed gaps (e.g. system sleep) and ignores non-positive deltas", () => {
  const initial = createDefaultGitHubStarPromptState();
  const ts = dayTimestamp(2026, 12, 1);

  assert.equal(recordActiveUsageTick(initial, 0, ts), initial);
  assert.equal(recordActiveUsageTick(initial, -1000, ts), initial);

  const afterSleep = recordActiveUsageTick(initial, 8 * 60 * 60 * 1_000, ts);
  assert.equal(afterSleep.activeUsageMs, GITHUB_STAR_PROMPT_MAX_TICK_MS);
  assert.deepEqual(afterSleep.activeDays, ["2026-12-01"]);
});

test("buildGitHubStarPromptToast uses the required copy, Nora app mark, Star on GitHub action, and dismiss button", () => {
  let starred = 0;
  let dismissed = 0;
  const toast = buildGitHubStarPromptToast({
    onStar: () => { starred += 1; },
    onDismiss: () => { dismissed += 1; }
  });

  assert.equal(toast.title, GITHUB_STAR_PROMPT_TITLE);
  assert.equal(toast.description, GITHUB_STAR_PROMPT_DESCRIPTION);
  assert.equal(`${toast.title} ${toast.description}`, "Enjoying Nora? Give us a star on GitHub to let us know.");
  assert.equal(toast.variant, "info");
  assert.equal(toast.placement, "bottom-right");
  assert.equal(toast.density, "comfortable");
  assert.deepEqual(toast.icon, { kind: "app-mark", label: APP_SHORT_NAME });
  assert.equal(toast.dismissLabel, "Dismiss");
  assert.equal(toast.durationMs, Infinity);
  assert.equal(toast.primaryAction?.label, GITHUB_STAR_PROMPT_ACTION_LABEL);
  assert.equal(toast.primaryAction?.icon, "star");

  toast.primaryAction?.onClick();
  toast.onDismissed?.(1);
  assert.equal(starred, 1);
  assert.equal(dismissed, 1);
});

test("clicking Star on GitHub opens the Nora repository, dismisses the toast, and prevents repeated prompts", async () => {
  const storage = new MemoryStorage();
  accumulateMinutes(storage, 25, dayTimestamp(2026, 12, 1));
  accumulateMinutes(storage, 25, dayTimestamp(2026, 12, 2));
  accumulateMinutes(storage, 10, dayTimestamp(2026, 12, 3));

  const shown: Array<Omit<AppToast, "id">> = [];
  const dismissedIds: number[] = [];
  const openedUrls: string[] = [];
  const resolvedOutcomes: string[] = [];

  const toastId = showGitHubStarPromptToast({
    storage,
    now: () => 1_700_000_000_000,
    showToast: (toast) => {
      shown.push(toast);
      return 42;
    },
    dismissToast: (id) => {
      dismissedIds.push(id);
    },
    openExternalUrl: async (url) => {
      openedUrls.push(url);
    },
    onResolved: (outcome) => {
      resolvedOutcomes.push(outcome);
    }
  });

  assert.equal(toastId, 42);
  assert.equal(shown.length, 1);

  shown[0].primaryAction?.onClick();
  await Promise.resolve();

  assert.deepEqual(openedUrls, [APP_REPOSITORY_URL]);
  assert.deepEqual(dismissedIds, [42]);
  assert.deepEqual(resolvedOutcomes, ["starred"]);

  const persisted = readGitHubStarPromptState(storage);
  assert.equal(persisted.outcome, "starred");
  assert.equal(persisted.resolvedAtMs, 1_700_000_000_000);
  assert.equal(shouldShowGitHubStarPrompt(persisted), false);

  // Subsequent attempts stay hidden even after more usage.
  accumulateMinutes(storage, 30, dayTimestamp(2026, 12, 4));
  const secondId = showGitHubStarPromptToast({
    storage,
    showToast: (toast) => {
      shown.push(toast);
      return 43;
    },
    dismissToast: () => {},
    openExternalUrl: async () => {}
  });
  assert.equal(secondId, null);
  assert.equal(shown.length, 1);
});

test("dismissing the toast persists dismissal and prevents repeated prompts", () => {
  const storage = new MemoryStorage();
  accumulateMinutes(storage, 30, dayTimestamp(2026, 12, 1));
  accumulateMinutes(storage, 20, dayTimestamp(2026, 12, 2));
  accumulateMinutes(storage, 10, dayTimestamp(2026, 12, 3));

  const shown: Array<Omit<AppToast, "id">> = [];
  const resolvedOutcomes: string[] = [];

  const toastId = showGitHubStarPromptToast({
    storage,
    now: () => 1_700_000_005_000,
    showToast: (toast) => {
      shown.push(toast);
      return 7;
    },
    dismissToast: () => {},
    openExternalUrl: async () => {},
    onResolved: (outcome) => {
      resolvedOutcomes.push(outcome);
    }
  });

  assert.equal(toastId, 7);
  shown[0].onDismissed?.(7);

  assert.deepEqual(resolvedOutcomes, ["dismissed"]);
  const persisted = readGitHubStarPromptState(storage);
  assert.equal(persisted.outcome, "dismissed");
  assert.equal(persisted.resolvedAtMs, 1_700_000_005_000);

  // Dismissed state freezes further usage tracking and never shows again.
  const next = recordActiveUsageTick(persisted, GITHUB_STAR_PROMPT_TICK_MS, dayTimestamp(2026, 12, 4));
  assert.equal(next, persisted);
  assert.equal(shouldShowGitHubStarPrompt(persisted), false);

  const retryId = showGitHubStarPromptToast({
    storage,
    showToast: (toast) => {
      shown.push(toast);
      return 8;
    },
    dismissToast: () => {},
    openExternalUrl: async () => {}
  });
  assert.equal(retryId, null);
  assert.equal(shown.length, 1);
});

test("markGitHubStarPromptResolved preserves a starred outcome against later dismissal", () => {
  const storage = new MemoryStorage();
  const starred = markGitHubStarPromptResolved("starred", 1_000, storage);
  assert.equal(starred.outcome, "starred");

  const afterLateDismiss = resolveGitHubStarPromptState(starred, "dismissed", 2_000);
  assert.equal(afterLateDismiss.outcome, "starred");
  assert.equal(afterLateDismiss.resolvedAtMs, 1_000);
  assert.ok(storage.getItem(GITHUB_STAR_PROMPT_STORAGE_KEY));
});

test("showGitHubStarPromptPreviewToast shows immediately, opens the repo, and dismisses without mutating storage", async () => {
  const shown: Array<Omit<AppToast, "id">> = [];
  const dismissedIds: number[] = [];
  const openedUrls: string[] = [];

  const toastId = showGitHubStarPromptPreviewToast({
    showToast: (toast) => {
      shown.push(toast);
      return 99;
    },
    dismissToast: (id) => {
      dismissedIds.push(id);
    },
    openExternalUrl: async (url) => {
      openedUrls.push(url);
    }
  });

  assert.equal(toastId, 99);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, GITHUB_STAR_PROMPT_TITLE);
  assert.equal(shown[0].primaryAction?.label, GITHUB_STAR_PROMPT_ACTION_LABEL);

  shown[0].primaryAction?.onClick();
  await Promise.resolve();

  assert.deepEqual(openedUrls, [APP_REPOSITORY_URL]);
  assert.deepEqual(dismissedIds, [99]);
});
