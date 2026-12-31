import {
  FEATURED_ONBOARDING_TOOL_IDS,
  partitionOnboardingTools,
  onboardingSignIns,
  onboardingToolsStatus
} from "@/components/app/logic/onboardingTools";
import type { AgentCatalogEntry } from "@shared/appTypes";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import assert from "node:assert/strict";
import test from "node:test";

function createTool(overrides: Partial<AgentCatalogEntry> & { id: string }): AgentCatalogEntry {
  return {
    label: overrides.id,
    aliases: [overrides.id],
    launchCommand: overrides.id,
    installTemplate: `npm install -g ${overrides.id}`,
    description: `${overrides.id} CLI`,
    usageNotes: [],
    authFields: [],
    supportsUsageStatus: false,
    usageDashboardUrl: null,
    supportsAccountSwitch: false,
    detected: false,
    enabled: false,
    detectedCommand: null,
    detectedPath: null,
    detectionProbe: null,
    detectionStdout: null,
    detectionStderr: null,
    installStatus: "idle",
    installLog: [],
    config: {
      values: {},
      updatedAt: null
    },
    ...overrides
  };
}

const claude: NativeProvider = { kind: "claude", instanceId: "claude", label: "Claude", reportsMcp: true };
const codex: NativeProvider = { kind: "codex", instanceId: "codex", label: "Codex", reportsMcp: true };
const catalog = (authentication: "required" | "present") => ({ status: "available", catalog: { authentication } }) as ModelCatalogState;

test("partitionOnboardingTools puts Claude, Codex, and Antigravity in featured order", () => {
  const tools = [
    createTool({ id: "codex", label: "Codex" }),
    createTool({ id: "cursor", label: "Cursor Agent" }),
    createTool({ id: "antigravity", label: "Antigravity" }),
    createTool({ id: "claude", label: "Claude Code" }),
    createTool({ id: "opencode", label: "OpenCode" })
  ];

  const { featured, extras } = partitionOnboardingTools(tools);

  assert.deepEqual(
    featured.map((tool) => tool.id),
    [...FEATURED_ONBOARDING_TOOL_IDS]
  );
  assert.deepEqual(
    extras.map((tool) => tool.id),
    ["cursor", "opencode"]
  );
});

test("partitionOnboardingTools floats detected extras ahead of uninstalled extras while keeping catalog order", () => {
  const tools = [
    createTool({ id: "pi", detected: false, enabled: false }),
    createTool({ id: "cursor", detected: true, enabled: false }),
    createTool({ id: "goose", detected: false, enabled: false }),
    createTool({ id: "opencode", detected: true, enabled: true }),
    createTool({ id: "grok", detected: true, enabled: true }),
    createTool({ id: "copilot", detected: true, enabled: false })
  ];

  const { featured, extras } = partitionOnboardingTools(tools);

  assert.deepEqual(featured, []);
  assert.deepEqual(
    extras.map((tool) => tool.id),
    ["opencode", "grok", "cursor", "copilot", "pi", "goose"]
  );
});

test("only signed-in providers count as ready", () => {
  const providers = [claude, codex];
  const partition = partitionOnboardingTools([
    createTool({ id: "claude", detected: true, enabled: true }),
    createTool({ id: "codex", detected: true, enabled: true }),
    createTool({ id: "cursor", detected: true, enabled: true })
  ]);
  const read = (states: Partial<Record<string, ModelCatalogState>>) =>
    onboardingSignIns(partition.featured, providers, (key) => states[key] ?? { status: "idle" });
  const claudeKey = nativeProviderKey(claude), codexKey = nativeProviderKey(codex);

  assert.equal(onboardingToolsStatus(partition, read({})), "Checking which providers are signed in…");
  const signedOut = read({ [claudeKey]: catalog("required"), [codexKey]: catalog("required") });
  assert.deepEqual(signedOut.get("claude"), { status: "signed-out", provider: claude });
  assert.equal(onboardingToolsStatus(partition, signedOut), "Sign in to at least one provider to get started");
  assert.equal(onboardingToolsStatus(partition, read({ [claudeKey]: catalog("present"), [codexKey]: catalog("required") })), "1 provider ready in Nora");
  assert.equal(onboardingToolsStatus(partition, onboardingSignIns(partition.featured, [], () => ({ status: "idle" }))), "3 providers installed",
    "agents Nora has not connected yet are installed, not ready");
});

test("setup asks for an install or an enabled provider before any sign-in", () => {
  assert.match(onboardingToolsStatus(partitionOnboardingTools([createTool({ id: "claude", detected: false, enabled: false })]), new Map()), /^Install a provider/);
  assert.match(onboardingToolsStatus(partitionOnboardingTools([createTool({ id: "claude", detected: true, enabled: false })]), new Map()), /^1 detected/);
});
