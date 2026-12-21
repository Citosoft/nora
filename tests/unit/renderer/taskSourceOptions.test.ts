import assert from "node:assert/strict";
import test from "node:test";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import { buildTaskSourceOptions } from "@/components/app/logic/taskSourceOptions";

const providers: NativeProvider[] = [
  { kind: "codex", instanceId: "local", label: "Codex", reportsMcp: true },
  { kind: "claude", instanceId: "work", label: "Claude (Work)", reportsMcp: true },
  { kind: "claude", instanceId: "local", label: "Claude", reportsMcp: true },
  { kind: "antigravity", instanceId: "local", label: "Antigravity", reportsMcp: false },
  { kind: "cursor", instanceId: "local", label: "Cursor", reportsMcp: false },
  { kind: "opencode", instanceId: "local", label: "OpenCode", reportsMcp: false }
];

const agentCatalog = [
  { id: "codex", label: "Codex", enabled: true },
  { id: "claude", label: "Claude", enabled: true },
  { id: "antigravity", label: "Antigravity", enabled: true },
  { id: "cursor", label: "Cursor", enabled: false },
  { id: "opencode", label: "OpenCode", enabled: true },
  { id: "copilot", label: "GitHub Copilot", enabled: true }
];

test("lists every installed enabled runtime provider (native and ACP) deduplicated by kind", () => {
  const options = buildTaskSourceOptions({
    providers,
    agentCatalog,
    selected: "cloud",
    includeLocal: true
  });
  assert.deepEqual(options, [
    { value: "codex", label: "Codex runtime (existing sign-in)" },
    { value: "claude", label: "Claude runtime (existing sign-in)" },
    { value: "antigravity", label: "Antigravity runtime (existing sign-in)" },
    { value: "opencode", label: "OpenCode runtime (existing sign-in)" },
    { value: "cloud", label: "Cloud API (BYOK)" },
    { value: "local", label: "Local model" }
  ]);
});

test("preserves a disabled or unavailable saved runtime provider and omits local when disallowed", () => {
  const withDisabled = buildTaskSourceOptions({
    providers,
    agentCatalog,
    selected: "cursor",
    includeLocal: false
  });
  assert.equal(withDisabled.some((entry) => String(entry.value) === "local"), false);
  assert.deepEqual(
    withDisabled.find((entry) => entry.value === "cursor"),
    { value: "cursor", label: "Cursor runtime (existing sign-in) (disabled)" }
  );

  const withUnavailable = buildTaskSourceOptions({
    providers,
    agentCatalog,
    selected: "copilot",
    includeLocal: true
  });
  assert.deepEqual(
    withUnavailable.find((entry) => entry.value === "copilot"),
    { value: "copilot", label: "GitHub Copilot runtime (existing sign-in) (unavailable)" }
  );
});
