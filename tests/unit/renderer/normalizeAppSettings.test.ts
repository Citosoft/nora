import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import { canGenerateSimpleText, parseAiSimpleTaskProvider, parseRuntimeModelByProvider } from "@shared/ai/settings";
import { normalizeAppSettings } from "@/components/app/logic/normalizeAppSettings";

for (const provider of ["codex", "claude", "antigravity", "cursor", "opencode", "local", "cloud"] as const) {
  test(`${provider} selection survives renderer normalization and repeated settings saves`, () => {
    const selected = { ...DEFAULT_APP_SETTINGS, ai: { ...DEFAULT_APP_SETTINGS.ai, simpleTaskProvider: provider } };
    const normalized = normalizeAppSettings(selected);
    assert.equal(normalized.ai.simpleTaskProvider, provider);
    assert.equal(normalizeAppSettings(normalized).ai.simpleTaskProvider, provider);
    assert.equal(parseAiSimpleTaskProvider(provider), provider);
    assert.equal(canGenerateSimpleText(normalized.ai), provider !== "cloud");
  });
}

test("ACP runtime models survive parseRuntimeModelByProvider and renderer normalization", () => {
  const parsed = parseRuntimeModelByProvider({ codex: "gpt-5-mini", antigravity: "gemini-3-flash", unknown: "ignored" });
  assert.deepEqual(parsed, { codex: "gpt-5-mini", claude: null, antigravity: "gemini-3-flash" });
  const selected = {
    ...DEFAULT_APP_SETTINGS,
    ai: {
      ...DEFAULT_APP_SETTINGS.ai,
      simpleTaskProvider: "antigravity" as const,
      runtimeModelByProvider: { codex: null, claude: null, antigravity: "gemini-3-flash" }
    }
  };
  assert.equal(normalizeAppSettings(selected).ai.runtimeModelByProvider.antigravity, "gemini-3-flash");
});

test("cloud generation needs a nonblank key, while invalid stored sources use the existing default", () => {
  assert.equal(canGenerateSimpleText({ ...DEFAULT_APP_SETTINGS.ai, apiKeys: { openai: " ", anthropic: "", google: "" } }), false);
  assert.equal(canGenerateSimpleText({ ...DEFAULT_APP_SETTINGS.ai, apiKeys: { openai: "", anthropic: "test-key", google: "" } }), true);
  for (const value of [undefined, null, "invalid", {}, 1]) assert.equal(parseAiSimpleTaskProvider(value), "cloud");
});

test("lifecycle preferences survive renderer normalization", () => {
  const settings = { ...DEFAULT_APP_SETTINGS, lifecycle: { keepRunningInBackground: true, launchAtLogin: true, keepAwakeWithRelay: false } };
  assert.deepEqual(normalizeAppSettings(settings).lifecycle, settings.lifecycle);
});

test("Home triage requires explicit opt-in and survives subsequent saves", () => {
  assert.equal(DEFAULT_APP_SETTINGS.ai.homeTriageEnabled, false);
  const ai = { ...DEFAULT_APP_SETTINGS.ai, homeTriageEnabled: true };
  assert.equal(normalizeAppSettings(normalizeAppSettings({ ...DEFAULT_APP_SETTINGS, ai })).ai.homeTriageEnabled, true);
});

test("Home triage limits survive saves and fall back independently for invalid values", () => {
  const homeTriageLimits = { batchSize: 12, dailyReviews: 10, intervalMinutes: 90 };
  const ai = { ...DEFAULT_APP_SETTINGS.ai, homeTriageLimits };
  assert.deepEqual(normalizeAppSettings(normalizeAppSettings({ ...DEFAULT_APP_SETTINGS, ai })).ai.homeTriageLimits, homeTriageLimits);
  const invalid = { ...ai, homeTriageLimits: { batchSize: 0, dailyReviews: 10, intervalMinutes: -1 } };
  assert.deepEqual(normalizeAppSettings({ ...DEFAULT_APP_SETTINGS, ai: invalid }).ai.homeTriageLimits,
    { batchSize: 8, dailyReviews: 10, intervalMinutes: 60 });
});

test("Home remembers individual email choices across saves", () => {
  const homeMailSources = { personal: false, work: true };
  const ai = { ...DEFAULT_APP_SETTINGS.ai, homeMailSources };
  assert.deepEqual(normalizeAppSettings(normalizeAppSettings({ ...DEFAULT_APP_SETTINGS, ai })).ai.homeMailSources, homeMailSources);
});
