import assert from "node:assert/strict";
import test from "node:test";
import {
  formatEnvLines,
  formatProfileLabel,
  parseEnvLines,
  parseProviderProfiles,
  providerProfileDisplayLabel,
  slugifyProviderProfileId,
  validateProviderProfile
} from "@shared/providers/providerInstances";

test("provider profiles validate IDs, deduplicate, format labels, and round-trip env lines", () => {
  assert.equal(slugifyProviderProfileId("Work Account"), "work-account");
  assert.equal(slugifyProviderProfileId("local"), "custom");
  assert.equal(formatProfileLabel("local"), "Personal");
  assert.equal(formatProfileLabel("client-a"), "Client A");

  const valid = parseProviderProfiles([
    { id: "work", label: "Work", providers: ["claude", "codex", "claude"], env: { ANTHROPIC_BASE_URL: "https://example.com" }, secretEnv: { ANTHROPIC_API_KEY: "WORK_KEY" } },
    { id: "local", label: "Reserved should be dropped", providers: [], env: {} },
    { id: "work", label: "Duplicate should be dropped", providers: [], env: {} }
  ]);
  assert.equal(valid.length, 1);
  assert.equal(valid[0]?.id, "work");
  assert.deepEqual(valid[0]?.providers, ["claude", "codex"]);
  assert.deepEqual(valid[0]?.secretEnv, { ANTHROPIC_API_KEY: "WORK_KEY" });
  assert.equal(providerProfileDisplayLabel("local", valid), "Personal");
  assert.equal(providerProfileDisplayLabel("work", valid), "Work");

  assert.match(validateProviderProfile({ id: "local", label: "X", providers: [], env: {} }, valid) ?? "", /reserved/);
  assert.match(validateProviderProfile({ id: "work", label: "X", providers: [], env: {} }, valid) ?? "", /already exists/);
  assert.equal(validateProviderProfile({ id: "work", label: "Work Updated", providers: [], env: {} }, valid, "work"), null);

  const env = parseEnvLines("# comment\nFOO=bar\nBAZ=qux=1\n");
  assert.deepEqual(env, { FOO: "bar", BAZ: "qux=1" });
  assert.equal(formatEnvLines(env), "FOO=bar\nBAZ=qux=1");
});

test("matchProviderInstance matches exact instances and legacy kind-as-instanceId defaults", async () => {
  const { matchProviderInstance } = await import("@shared/providers/providerInstances");
  const providers = [
    { kind: "claude", instanceId: "local" },
    { kind: "codex", instanceId: "local" },
    { kind: "claude", instanceId: "work" }
  ];
  assert.deepEqual(matchProviderInstance(providers, "codex", "local"), { kind: "codex", instanceId: "local" });
  assert.deepEqual(matchProviderInstance(providers, "claude", "work"), { kind: "claude", instanceId: "work" });
  assert.deepEqual(matchProviderInstance(providers, "claude", "claude"), { kind: "claude", instanceId: "local" });
  assert.deepEqual(matchProviderInstance(providers, "codex", null), { kind: "codex", instanceId: "local" });
  assert.equal(matchProviderInstance(providers, "claude", "missing-profile"), null);
});
