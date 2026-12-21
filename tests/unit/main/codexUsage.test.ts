import {
  buildCodexUsageDetails,
  buildCodexUsageWindows,
  classifyCodexUsageError,
  parseCodexAccountSummary,
  parseCodexRateLimitsResponse
} from "@main/agent-usage/codexUsage";
import { getCodexUsageStatus } from "@main/agent-usage/codexUsageStatus";
import assert from "node:assert/strict";
import test from "node:test";

test("buildCodexUsageWindows maps primary 5-hour and secondary weekly limits accurately", () => {
  const payload = parseCodexRateLimitsResponse({
    rateLimits: {
      limitId: "codex",
      limitName: null,
      primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1797281638 },
      secondary: { usedPercent: 61, windowDurationMins: 10080, resetsAt: 1797719770 },
      credits: { hasCredits: false, unlimited: false, balance: null },
      planType: "team"
    },
    rateLimitsByLimitId: {
      codex: {
        limitId: "codex",
        limitName: null,
        primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1797281638 },
        secondary: { usedPercent: 61, windowDurationMins: 10080, resetsAt: 1797719770 },
        credits: { hasCredits: false, unlimited: false, balance: null },
        planType: "team"
      }
    }
  });
  assert.ok(payload);

  const windows = buildCodexUsageWindows(payload, new Date("2026-12-14T19:57:00.000Z"));
  assert.equal(windows.length, 2);
  assert.deepEqual(
    windows.map(({ id, period, label, shortLabel, percentLeft }) => ({ id, period, label, shortLabel, percentLeft })),
    [
      { id: "hourly", period: "session", label: "5-hour", shortLabel: "H", percentLeft: 0 },
      { id: "weekly", period: "weekly", label: "Weekly", shortLabel: "W", percentLeft: 39 }
    ]
  );
  assert.ok(windows[0]?.resetsLabel);
  assert.ok(windows[1]?.resetsLabel);
});

test("buildCodexUsageWindows appends distinct model-scoped buckets after primary codex limits", () => {
  const payload = parseCodexRateLimitsResponse({
    rateLimits: {
      limitId: "codex",
      primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: null },
      secondary: { usedPercent: 10, windowDurationMins: 10080, resetsAt: null }
    },
    rateLimitsByLimitId: {
      codex: {
        limitId: "codex",
        primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: null },
        secondary: { usedPercent: 10, windowDurationMins: 10080, resetsAt: null }
      },
      codex_spark: {
        limitId: "codex_spark",
        limitName: "GPT-5.3-Codex-Spark",
        primary: { usedPercent: 80, windowDurationMins: 300, resetsAt: null },
        secondary: { usedPercent: 45, windowDurationMins: 10080, resetsAt: null }
      }
    }
  });
  assert.ok(payload);

  const windows = buildCodexUsageWindows(payload, new Date("2026-12-14T19:57:00.000Z"));
  assert.deepEqual(
    windows.map(({ id, period, label, percentLeft }) => ({ id, period, label, percentLeft })),
    [
      { id: "hourly", period: "session", label: "5-hour", percentLeft: 75 },
      { id: "weekly", period: "weekly", label: "Weekly", percentLeft: 90 },
      { id: "codex_spark:session", period: "session", label: "5-hour · GPT-5.3-Codex-Spark", percentLeft: 20 },
      { id: "codex_spark:weekly", period: "weekly", label: "Weekly · GPT-5.3-Codex-Spark", percentLeft: 55 }
    ]
  );
});

test("buildCodexUsageWindows falls back to primary/secondary slot roles when windowDurationMins is absent", () => {
  const payload = parseCodexRateLimitsResponse({
    rateLimits: {
      primary: { usedPercent: 12 },
      secondary: { usedPercent: 48 }
    }
  });
  assert.ok(payload);

  const windows = buildCodexUsageWindows(payload, new Date("2026-12-14T19:57:00.000Z"));
  assert.deepEqual(
    windows.map(({ id, period, label, percentLeft }) => ({ id, period, label, percentLeft })),
    [
      { id: "hourly", period: "session", label: "5-hour", percentLeft: 88 },
      { id: "weekly", period: "weekly", label: "Weekly", percentLeft: 52 }
    ]
  );
});

test("buildCodexUsageDetails formats plan type and credits and omits unknown plans", () => {
  const payload = parseCodexRateLimitsResponse({
    rateLimits: {
      planType: "team",
      credits: { hasCredits: true, unlimited: false, balance: "$12.50" }
    }
  });
  assert.ok(payload);
  assert.deepEqual(buildCodexUsageDetails(payload), [
    { label: "Plan", value: "Team" },
    { label: "Credits", value: "$12.50" }
  ]);

  const unknownPlan = parseCodexRateLimitsResponse({
    rateLimits: {
      planType: "unknown",
      credits: { hasCredits: false, unlimited: true, balance: null }
    }
  });
  assert.ok(unknownPlan);
  assert.deepEqual(buildCodexUsageDetails(unknownPlan), [{ label: "Credits", value: "Unlimited" }]);
});

test("classifyCodexUsageError distinguishes auth, API key, timeout, and network errors", () => {
  assert.equal(
    classifyCodexUsageError(new Error("codex account authentication required to read rate limits")).status,
    "unavailable"
  );
  assert.equal(
    classifyCodexUsageError(
      new Error("codex account authentication required to read rate limits"),
      parseCodexAccountSummary({ account: { type: "apiKey" } })
    ).notice,
    "Codex is using an API key, so there are no subscription usage limits to show."
  );
  assert.equal(
    classifyCodexUsageError(new Error("Codex did not respond to account/rateLimits/read")).notice,
    "Codex usage check timed out."
  );
  assert.equal(
    classifyCodexUsageError(new Error("failed to fetch codex rate limits: error sending request for url")).notice,
    "Codex usage could not be reached."
  );
});

test("getCodexUsageStatus builds structured ToolUsageInfo from app-server RPC", async () => {
  const info = await getCodexUsageStatus({
    title: "Codex CLI Usage",
    executable: "codex",
    env: {},
    account: null,
    hintLines: [],
    nowIso: () => "2026-12-14T19:57:00.000Z",
    queryRpc: async () => ({
      rateLimits: {
        rateLimits: {
          limitId: "codex",
          primary: { usedPercent: 30, windowDurationMins: 300, resetsAt: 1797281638 },
          secondary: { usedPercent: 55, windowDurationMins: 10080, resetsAt: 1797719770 },
          planType: "plus"
        }
      },
      account: {
        account: { type: "chatgpt", email: "dev@example.com", planType: "plus" }
      }
    })
  });

  assert.equal(info.status, "available");
  assert.equal(info.account, "dev@example.com");
  assert.equal(info.windows.length, 2);
  assert.equal(info.windows[0]?.period, "session");
  assert.equal(info.windows[0]?.percentLeft, 70);
  assert.equal(info.windows[1]?.period, "weekly");
  assert.equal(info.windows[1]?.percentLeft, 45);
  assert.deepEqual(info.details, [{ label: "Plan", value: "Plus" }]);
});
