import { MANUAL_TRIGGER_FIELDS } from "@shared/loops/triggers";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { publishLibraryItemRequestSchema } from "@shared/org-server/library";
import {
  buildInstalledBotDefinition,
  buildInstalledWorkflowPayload,
  detectPotentialSecrets,
  encodePortableApp,
  encodePortableBot,
  encodePortableWorkflow,
  parsePortableApp,
  parsePortableBot,
  parsePortableWorkflow
} from "@shared/org-server/libraryCodecs";
import type { AppDefinition } from "@shared/types/apps/apps.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { LoopDefinition } from "@shared/types/loop.types";

const LINEAR_CONNECTOR_ID = "11111111-1111-4111-8111-111111111111";
const PRIVATE_CONNECTOR_ID = "22222222-2222-4222-8222-222222222222";

const sampleConnectors: Connector[] = [
  {
    id: LINEAR_CONNECTOR_ID,
    name: "My Linear",
    serverName: "my_linear",
    url: "https://mcp.linear.app/mcp",
    enabled: true,
    auth: { kind: "oauth", customClient: false, signedIn: true },
    access: { workspaces: { kind: "all" }, bots: { kind: "all" } },
    status: "connected",
    tools: []
  },
  {
    id: PRIVATE_CONNECTOR_ID,
    name: "Internal API",
    serverName: "internal_api",
    url: "https://internal.acme.local/mcp",
    enabled: true,
    auth: { kind: "header", name: "X-Api-Key" },
    access: { workspaces: { kind: "all" }, bots: { kind: "all" } },
    status: "connected",
    tools: []
  }
];

describe("org library codecs", () => {
  it("encodes and installs a portable bot without leaking local ids, instance ids or account connectors", () => {
    const localBot: BotDefinition = {
      id: "triage-helper",
      name: "Triage Helper",
      role: "Issue triage assistant",
      instructions: "Review new issues and suggest priority.",
      connectorIds: [LINEAR_CONNECTOR_ID, PRIVATE_CONNECTOR_ID],
      accountConnectors: ["gmail-personal"],
      capabilities: { defaultAccess: "read", allowedTools: ["read_file"] },
      binding: { kind: "claude", instanceId: "claude-work-profile", model: "claude-sonnet-4-5", reasoning: "high", permissionPolicy: "strict" },
      avatar: { seed: 42, shape: "hexagon", palette: "indigo", eyes: "dot" },
      scope: { kind: "workspace", workspaceId: "ws-local-secret-path", storage: "private" },
      revision: 4
    };

    const encoded = encodePortableBot(localBot, sampleConnectors);
    const wire = publishLibraryItemRequestSchema.parse(encoded);
    assert.equal(wire.kind, "bot");
    assert.deepEqual(wire.requirements.connectors, ["linear"]);

    const serialized = JSON.stringify(wire.definition);
    assert.equal(serialized.includes("claude-work-profile"), false);
    assert.equal(serialized.includes(LINEAR_CONNECTOR_ID), false);
    assert.equal(serialized.includes("gmail-personal"), false);
    assert.equal(serialized.includes("ws-local-secret-path"), false);

    const parsed = parsePortableBot(wire.definition);
    assert.ok(parsed);
    assert.equal(parsed.name, "Triage Helper");

    const installed = buildInstalledBotDefinition({
      portable: parsed,
      requirements: wire.requirements,
      binding: { kind: "codex", instanceId: "codex", model: "gpt-5", reasoning: null, permissionPolicy: null },
      scope: { kind: "global" },
      takenIds: new Set(["nora", "triage-helper"]),
      connectors: sampleConnectors
    });
    assert.equal(installed.id, "triage-helper-2");
    assert.deepEqual(installed.connectorIds, [LINEAR_CONNECTOR_ID]);
    assert.equal(installed.binding.kind, "codex");
    assert.equal(installed.scope.kind, "global");
    assert.equal(installed.revision, 1);
  });

  it("encodes and installs a portable workflow without local workspace, instance or bot ids", () => {
    const workflow: LoopDefinition = {
      id: "loop-local-1",
      projectId: "proj-local-99",
      name: "Implement and review",
      description: "Write code then run a review pass.", goalHint: "Describe the change you want.", defaultGoal: "Ship the weekly release notes.",
      stages: [
        { id: "s1", kind: "writer", name: "Builder", toolId: "claude", instanceId: "claude-personal", model: "claude-sonnet-4-5", instructions: "Implement the change.", botId: "local-bot-1" },
        { id: "s2", kind: "reviewer", name: "Reviewer", toolId: "codex", instanceId: "codex-work", model: "gpt-5", instructions: "Review the diff.", reworkStageId: "s1" }
      ],
      limits: { maxIterations: 3, maxDurationMs: 600_000, roleTimeoutMs: 120_000 },
      ...MANUAL_TRIGGER_FIELDS,
      createdAt: "2026-12-11T09:00:00.000Z",
      updatedAt: "2026-12-11T09:30:00.000Z"
    };

    const encoded = encodePortableWorkflow(workflow);
    const wire = publishLibraryItemRequestSchema.parse(encoded);
    assert.equal(wire.kind, "workflow");

    const serialized = JSON.stringify(wire.definition);
    assert.equal(serialized.includes("proj-local-99"), false);
    assert.equal(serialized.includes("claude-personal"), false);
    assert.equal(serialized.includes("local-bot-1"), false);

    const parsed = parsePortableWorkflow(wire.definition);
    assert.ok(parsed);

    const payload = buildInstalledWorkflowPayload({
      portable: parsed,
      projectId: "proj-teammate",
      availableToolIds: ["claude"],
      fallbackToolId: "claude",
      id: "loop-installed-1"
    });
    assert.equal(payload.projectId, "proj-teammate");
    assert.equal(payload.definition.id, "loop-installed-1");
    assert.equal(payload.definition.goalHint, "Describe the change you want.");
    assert.equal(payload.definition.defaultGoal, "Ship the weekly release notes.");
    assert.equal(payload.definition.stages[0]?.toolId, "claude");
    assert.equal(payload.definition.stages[0]?.model, "claude-sonnet-4-5");
    // Reviewer's codex is unavailable on the teammate's computer, so it falls back to claude with default model.
    assert.equal(payload.definition.stages[1]?.toolId, "claude");
    assert.equal(payload.definition.stages[1]?.model, null);
    assert.equal(payload.definition.stages[1]?.reworkStageId, "s1");
  });

  it("carries manual and schedule triggers but installs them paused, and resets local-id triggers to manual", () => {
    const base: LoopDefinition = {
      id: "loop-trigger-1",
      projectId: "proj-local-1",
      name: "Nightly",
      description: "", goalHint: "", defaultGoal: "",
      stages: [{ id: "s1", kind: "writer", name: "Builder", toolId: "claude", model: null, instructions: "Build." }],
      limits: { maxIterations: 3, maxDurationMs: 600_000, roleTimeoutMs: 120_000 },
      trigger: { kind: "schedule", schedule: { kind: "daily", time: "02:00" }, timezone: "Europe/London", missedPolicy: "run-once" },
      triggerEnabled: true,
      createdAt: "2026-12-11T09:00:00.000Z",
      updatedAt: "2026-12-11T09:30:00.000Z"
    };
    const install = (definition: LoopDefinition) => {
      const parsed = parsePortableWorkflow(encodePortableWorkflow(definition).definition);
      assert.ok(parsed);
      return buildInstalledWorkflowPayload({ portable: parsed, projectId: "p", availableToolIds: ["claude"], fallbackToolId: "claude", id: "new" }).definition;
    };
    const scheduled = install(base);
    assert.deepEqual(scheduled.trigger, base.trigger);
    assert.equal(scheduled.triggerEnabled, false);

    const local = [
      { kind: "connector-poll", connectorId: "6f1c2d3e-0000-4000-8000-000000000000", tool: "list", args: {}, pollMinutes: 15 },
      { kind: "workflow-finished", workflowId: "loop-other-local", outcome: "any" }
    ] as const;
    for (const trigger of local) {
      const encoded = encodePortableWorkflow({ ...base, trigger });
      const serialized = JSON.stringify(encoded.definition);
      assert.equal(serialized.includes("loop-other-local") || serialized.includes("6f1c2d3e"), false);
      assert.deepEqual(install({ ...base, trigger }).trigger, { kind: "manual" });
    }
  });

  it("encodes and installs approval stages while stripping user-specific approver ids to a portable role", () => {
    const workflow: LoopDefinition = {
      id: "loop-approval-1",
      projectId: "proj-local-1",
      name: "Deploy with sign-off",
      description: "Build then request manager approval.", goalHint: "", defaultGoal: "",
      stages: [
        { id: "work", kind: "writer", name: "Prepare release", toolId: "claude", model: null, instructions: "Prepare release notes." },
        {
          id: "gate",
          kind: "approval",
          name: "Manager approval",
          toolId: "",
          model: null,
          instructions: "Confirm release notes and version bump.",
          reworkStageId: "work",
          approval: { approver: { kind: "user", userId: "user_private_123" }, expiresInHours: 24 }
        }
      ],
      limits: { maxIterations: 3, maxDurationMs: 600_000, roleTimeoutMs: 120_000 },
      ...MANUAL_TRIGGER_FIELDS,
      createdAt: "2026-12-11T09:00:00.000Z",
      updatedAt: "2026-12-11T09:30:00.000Z"
    };

    const encoded = encodePortableWorkflow(workflow);
    const wire = publishLibraryItemRequestSchema.parse(encoded);
    assert.equal(JSON.stringify(wire.definition).includes("user_private_123"), false);

    const parsed = parsePortableWorkflow(wire.definition);
    assert.ok(parsed);
    const payload = buildInstalledWorkflowPayload({
      portable: parsed,
      projectId: "proj-target",
      availableToolIds: ["claude"],
      fallbackToolId: "claude",
      id: "loop-installed-approval"
    });
    const gate = payload.definition.stages[1];
    assert.equal(gate?.kind, "approval");
    assert.equal(gate?.toolId, "");
    assert.equal(gate?.reworkStageId, "work");
    assert.deepEqual(gate?.approval, { approver: { kind: "role", role: "admin" }, expiresInHours: 24 });
  });

  it("encodes and parses a portable app using the existing credential-free AppFile format", () => {
    const app: AppDefinition = {
      id: "app-local-1",
      name: "Linear Triage Board",
      workspaceId: "ws-local",
      threadId: null,
      version: 2,
      trusted: true,
      suggestions: [],
      icon: "layout-dashboard",
      createdAt: "2026-12-11T08:00:00.000Z",
      updatedAt: "2026-12-11T09:00:00.000Z",
      spec: {
        sources: {
          issues: {
            kind: "connector",
            connectorId: LINEAR_CONNECTOR_ID,
            tool: "list_issues",
            args: {},
            select: "$",
            refresh: { kind: "open" }
          }
        },
        actions: {},
        alerts: {},
        ui: {
          root: "root",
          elements: {
            root: { type: "Stack", props: { gap: "md" }, children: [] }
          }
        }
      }
    };

    const encoded = encodePortableApp(app, sampleConnectors, "2026-12-11T10:00:00.000Z");
    const wire = publishLibraryItemRequestSchema.parse(encoded);
    assert.equal(wire.kind, "app");
    assert.deepEqual(wire.requirements.connectors, ["linear"]);

    const parsed = parsePortableApp(wire.definition);
    assert.ok(parsed);
    assert.equal(parsed.format, "nora-app");
    assert.equal(parsed.name, "Linear Triage Board");
    assert.equal(parsed.connectors[LINEAR_CONNECTOR_ID]?.url, "https://mcp.linear.app/mcp");
  });

  it("detects embedded credentials before publishing without returning secret values", () => {
    const clean = detectPotentialSecrets({
      name: "Triage",
      instructions: "Summarise Linear issues and tag owners."
    });
    assert.deepEqual(clean, []);

    const fakeKey = "sk_" + "live_" + "1234567890abcdefghij";
    const fakeGithub = "ghp_" + "1234567890abcdefghijklmnop";
    const findings = detectPotentialSecrets({
      instructions: `Use ${fakeKey}`,
      stages: [{ instructions: `Header: Bearer ${fakeGithub}` }]
    });
    assert.equal(findings.length >= 2, true);
    assert.equal(findings[0]?.field, "instructions");
    assert.equal(findings[0]?.kind, "API secret key");
    assert.equal(JSON.stringify(findings).includes(fakeKey), false);
    assert.equal(JSON.stringify(findings).includes(fakeGithub), false);
  });
});
