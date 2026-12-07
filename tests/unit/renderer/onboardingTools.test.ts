import {
  FEATURED_ONBOARDING_TOOL_IDS,
  partitionOnboardingTools,
  summarizeOnboardingTools
} from "@/components/app/logic/onboardingTools";
import type { AgentCatalogEntry } from "@shared/appTypes";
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

test("summarizeOnboardingTools counts featured and extra detected/ready providers accurately", () => {
  const tools = [
    createTool({ id: "claude", detected: true, enabled: true }),
    createTool({ id: "codex", detected: true, enabled: false }),
    createTool({ id: "antigravity", detected: false, enabled: false }),
    createTool({ id: "cursor", detected: true, enabled: true }),
    createTool({ id: "opencode", detected: true, enabled: false }),
    createTool({ id: "grok", detected: false, enabled: false })
  ];

  const summary = summarizeOnboardingTools(partitionOnboardingTools(tools));

  assert.deepEqual(summary, {
    featuredReadyCount: 1,
    featuredDetectedCount: 2,
    featuredTotalCount: 3,
    extrasDetectedCount: 2,
    extrasReadyCount: 1,
    totalDetectedCount: 4,
    totalReadyCount: 2
  });
});
