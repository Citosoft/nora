import assert from "node:assert/strict";
import test from "node:test";
import { describePendingProviderTransition, diffProviderTransition, formatProviderTransitionText } from "@shared/conversations/providerTransitionSummary";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";

const base: ProviderBinding = { kind: "codex", instanceId: "default", model: "o3", permissionPolicy: "auto", reasoning: "medium" };

test("formats cross-provider, model-only, and settings-only transition summaries cleanly", () => {
  const crossProvider: ProviderBinding = { ...base, kind: "claude", model: "claude-sonnet-4-5" };
  assert.equal(diffProviderTransition(base, crossProvider).providerChanged, true);
  assert.equal(formatProviderTransitionText(base, crossProvider), "Switched from codex / o3 to claude / claude-sonnet-4-5 with saved context.");
  assert.equal(describePendingProviderTransition(base, crossProvider), "Next send switches to claude / claude-sonnet-4-5 with saved context.");

  const modelOnly: ProviderBinding = { ...base, model: "gpt-5" };
  assert.equal(diffProviderTransition(base, modelOnly).providerChanged, false);
  assert.equal(diffProviderTransition(base, modelOnly).modelChanged, true);
  assert.equal(formatProviderTransitionText(base, modelOnly), "Switched model from o3 to gpt-5 with saved context.");
  assert.equal(describePendingProviderTransition(base, modelOnly), "Next send switches to gpt-5 with saved context.");

  const settingsOnly: ProviderBinding = { ...base, reasoning: "high", permissionPolicy: "read" };
  assert.equal(formatProviderTransitionText(base, settingsOnly), "Updated permissions, reasoning on o3 with saved context.");
  assert.equal(describePendingProviderTransition(base, settingsOnly), "Next send applies updated permissions, reasoning with saved context.");
});
