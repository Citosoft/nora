import {
  buildAntigravityUsageDetails,
  buildAntigravityUsageWindows,
  classifyAntigravityUsageError,
  parseAntigravityCreditsPayload,
  parseAntigravityJsonOutput,
  parseAntigravityUsagePayload
} from "@main/agent-usage/antigravityUsage";
import { getAntigravityUsageStatus } from "@main/agent-usage/antigravityUsageStatus";
import assert from "node:assert/strict";
import test from "node:test";

// Trimmed from a live `agy -p /usage --output-format json` response.
const REAL_USAGE_RESPONSE = {
  conversation_id: "",
  status: "SUCCESS",
  response: "Gemini Models\tWeekly Limit Remaining\t100%\t2026-12-10T00:06:53Z\n",
  duration_seconds: 0,
  num_turns: 0,
  usage: {
    input_tokens: 0,
    output_tokens: 0,
    thinking_tokens: 0,
    cache_read_tokens: 0,
    total_tokens: 0
  },
  command: {
    name: "usage",
    data: {
      groups: [
        {
          name: "Gemini Models",
          description: "Models within this group: Gemini 4 Neon, Gemini 4 Carbon",
          buckets: [
            {
              id: "gemini-weekly",
              name: "Weekly Limit Remaining",
              window: "weekly",
              remaining_fraction: 0.9982474446296692,
              reset_time: "2026-12-10T00:06:53Z"
            },
            {
              id: "gemini-5h",
              name: "Five Hour Limit Remaining",
              window: "5h",
              remaining_fraction: 0.9929900169372559,
              reset_time: "2026-12-03T05:06:53Z"
            }
          ]
        },
        {
          name: "Claude and GPT models",
          description: "Models within this group: Claude Opus 5.5, Claude Sonnet 5.5",
          buckets: [
            {
              id: "3p-weekly",
              name: "Weekly Limit Remaining",
              window: "weekly",
              remaining_fraction: 1,
              reset_time: "1970-01-01T00:00:00Z"
            },
            {
              id: "3p-5h",
              name: "Five Hour Limit Remaining",
              window: "5h",
              remaining_fraction: 1,
              reset_time: "1970-01-01T00:00:00Z"
            }
          ]
        }
      ]
    }
  }
};

const REAL_CREDITS_RESPONSE = {
  conversation_id: "",
  status: "SUCCESS",
  response: "Remaining credits\t42\n",
  duration_seconds: 0,
  num_turns: 0,
  command: {
    name: "credits",
    data: {
      remaining_credits: 42,
      upgrade_uri: "https://antigravity.google/g1-upgrade"
    }
  }
};

test("parseAntigravityJsonOutput tolerates log preamble before JSON", () => {
  const raw = `I1203 startup log line\n${JSON.stringify(REAL_USAGE_RESPONSE)}\n`;
  const parsed = parseAntigravityJsonOutput(raw);
  assert.ok(parseAntigravityUsagePayload(parsed));
  assert.equal(parseAntigravityJsonOutput("not json at all"), null);
});

test("buildAntigravityUsageWindows orders 5h before weekly and ignores Unix epoch reset times", () => {
  const usage = parseAntigravityUsagePayload(REAL_USAGE_RESPONSE);
  assert.ok(usage);
  const windows = buildAntigravityUsageWindows(usage, new Date("2026-12-03T00:10:00Z"));

  assert.deepEqual(
    windows.map((window) => ({
      id: window.id,
      period: window.period,
      label: window.label,
      shortLabel: window.shortLabel,
      percentLeft: window.percentLeft,
      hasReset: window.resetsLabel !== null
    })),
    [
      { id: "gemini-5h", period: "session", label: "Session · Gemini", shortLabel: "S", percentLeft: 99, hasReset: true },
      { id: "gemini-weekly", period: "weekly", label: "Weekly · Gemini", shortLabel: "W", percentLeft: 100, hasReset: true },
      { id: "3p-5h", period: "session", label: "Session · Claude & GPT", shortLabel: "S", percentLeft: 100, hasReset: false },
      { id: "3p-weekly", period: "weekly", label: "Weekly · Claude & GPT", shortLabel: "W", percentLeft: 100, hasReset: false }
    ]
  );
});

test("buildAntigravityUsageWindows omits group suffix when only one group is present", () => {
  const windows = buildAntigravityUsageWindows(
    {
      groups: [
        {
          name: "Gemini Models",
          description: null,
          buckets: [
            { id: "gemini-5h", name: "Five Hour Limit Remaining", window: "5h", remainingFraction: 0.75, resetTime: null }
          ]
        }
      ]
    },
    new Date("2026-12-03T00:10:00Z")
  );

  assert.equal(windows.length, 1);
  assert.equal(windows[0].label, "Session");
  assert.equal(windows[0].percentLeft, 75);
});

test("parseAntigravityCreditsPayload and buildAntigravityUsageDetails format remaining credits", () => {
  const credits = parseAntigravityCreditsPayload(REAL_CREDITS_RESPONSE);
  assert.deepEqual(credits, {
    remainingCredits: 42,
    upgradeUri: "https://antigravity.google/g1-upgrade"
  });
  assert.deepEqual(buildAntigravityUsageDetails(credits), [{ label: "AI credits", value: "42" }]);
  assert.deepEqual(buildAntigravityUsageDetails(null), []);
});

test("getAntigravityUsageStatus returns windows and credits, and still succeeds if credits fail", async () => {
  const full = await getAntigravityUsageStatus({
    title: "Antigravity Usage",
    executable: "agy",
    env: {},
    nowIso: () => "2026-12-03T00:10:00.000Z",
    execFileAsync: async (_file, args) => ({
      stdout: JSON.stringify(args.includes("/credits") ? REAL_CREDITS_RESPONSE : REAL_USAGE_RESPONSE),
      stderr: ""
    })
  });

  assert.equal(full.status, "available");
  assert.equal(full.windows.length, 4);
  assert.deepEqual(full.details, [{ label: "AI credits", value: "42" }]);

  const withoutCredits = await getAntigravityUsageStatus({
    title: "Antigravity Usage",
    executable: "agy",
    env: {},
    nowIso: () => "2026-12-03T00:10:00.000Z",
    execFileAsync: async (_file, args) => {
      if (args.includes("/credits")) {
        throw new Error("credits command failed");
      }
      return { stdout: JSON.stringify(REAL_USAGE_RESPONSE), stderr: "" };
    }
  });

  assert.equal(withoutCredits.status, "available");
  assert.equal(withoutCredits.windows.length, 4);
  assert.equal(withoutCredits.details, undefined);
});

test("classifyAntigravityUsageError distinguishes timeouts and unauthenticated sessions", () => {
  assert.deepEqual(classifyAntigravityUsageError({ killed: true, signal: "SIGTERM" }), {
    status: "error",
    notice: "Antigravity usage timed out."
  });
  assert.deepEqual(classifyAntigravityUsageError({ stderr: "Error: user is not authenticated; please sign in." }), {
    status: "unavailable",
    notice: "Antigravity is not signed in. Open Antigravity to sign in, then check again."
  });
});
