import assert from "node:assert/strict";
import test from "node:test";
import { ConversationAccessError } from "@shared/conversations/errors";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import {
  alternativeHandoverProviders,
  defaultHandoverModelId,
  defaultHandoverPolicyId,
  isWaitForResetUsageLimitFailure,
  resolveHandoverBinding,
  shouldAutoPromptUsageLimitHandover,
  USAGE_LIMIT_HANDOVER_INSTRUCTION
} from "@/components/app/logic/usageLimitHandover";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import { threadBinding, threadWorkspaceFixture } from "./threadWorkspaceFixtures";

const now = new Date("2026-12-23T12:00:00.000Z");

const claudePersonal: NativeProvider = { kind: "claude", instanceId: "personal", label: "Claude Code", reportsMcp: true };
const claudeWork: NativeProvider = { kind: "claude", instanceId: "work", label: "Claude Code", reportsMcp: true };
const codexPersonal: NativeProvider = { kind: "codex", instanceId: "personal", label: "Codex", reportsMcp: true };
const cursorPersonal: NativeProvider = { kind: "cursor", instanceId: "personal", label: "Cursor", reportsMcp: false };

const codexCatalogData: Extract<ModelCatalogState, { status: "available" }>["catalog"] = {
  kind: "codex",
  instanceId: "personal",
  connection: "subscription",
  authentication: "present",
  models: [
    { id: "gpt-5.4", name: "GPT-5.4", description: "Flagship Codex model", reasoningEfforts: ["low", "high"], defaultReasoningEffort: "low" },
    { id: "gpt-5.4-mini", name: "GPT-5.4 Mini", description: "Fast Codex model", reasoningEfforts: [], defaultReasoningEffort: null }
  ],
  policies: [
    { id: "default", label: "Ask", description: "Ask before edits" },
    { id: "full-access", label: "Full access", description: "No prompts" }
  ],
  capabilities: {
    resume: true,
    interrupt: true,
    steering: true,
    approvals: true,
    questions: true,
    reasoning: true,
    attachments: true,
    turnChanges: true,
    subagentDetails: false,
    compaction: true,
    fork: false,
    subagentModel: false,
    additionalDirectories: false
  }
};

const codexCatalog: ModelCatalogState = { status: "available", catalog: codexCatalogData };

test("isWaitForResetUsageLimitFailure matches retryable usage limits awaiting reset and excludes budget caps or expired resets", () => {
  assert.equal(isWaitForResetUsageLimitFailure({ code: "usage-limit", message: "Claude usage limit reached", retryable: true, resetsAt: "2026-12-23T15:00:00.000Z" }, now), true);
  assert.equal(isWaitForResetUsageLimitFailure({ code: "usage-limit", message: "Codex usage limit reached", retryable: true }, now), true);
  assert.equal(isWaitForResetUsageLimitFailure({ code: "usage-limit", message: "Claude usage limit reached", retryable: true, resetsAt: "2026-12-23T11:00:00.000Z" }, now), false);
  assert.equal(isWaitForResetUsageLimitFailure({ code: "usage-limit", message: "Reached its $0.50 spending limit", retryable: false }, now), false);
  assert.equal(isWaitForResetUsageLimitFailure({ code: "provider", message: "Something went wrong", retryable: true }, now), false);
  assert.equal(isWaitForResetUsageLimitFailure(null, now), false);
});

test("shouldAutoPromptUsageLimitHandover gates on visibility, live or recent failure, dismissal, and handover eligibility", () => {
  const recentRun = {
    id: "run-1",
    state: "failed" as const,
    updatedAt: "2026-12-23T11:50:00.000Z",
    failure: { code: "usage-limit" as const, message: "Claude usage limit reached", retryable: true, resetsAt: "2026-12-23T15:00:00.000Z" }
  };
  const staleRun = { ...recentRun, id: "run-old", updatedAt: "2026-12-23T08:00:00.000Z" };
  const base = { visible: true, canChangeProvider: true, hasAlternativeProviders: true, run: recentRun, dismissed: false, observedLive: true, now };

  assert.equal(shouldAutoPromptUsageLimitHandover(base), true);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, visible: false }), false);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, dismissed: true }), false);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, canChangeProvider: false }), false);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, hasAlternativeProviders: false }), false);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, observedLive: false }), true);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, run: staleRun, observedLive: false }), false);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, run: staleRun, observedLive: true }), true);
  assert.equal(shouldAutoPromptUsageLimitHandover({ ...base, run: { ...recentRun, state: "completed", failure: null } }), false);
});

test("alternativeHandoverProviders excludes the exhausted provider instance and disabled providers, keeping other accounts", () => {
  const current = { kind: "claude" as const, instanceId: "personal" };
  const providers = [claudePersonal, claudeWork, codexPersonal, cursorPersonal];
  const alternatives = alternativeHandoverProviders(providers, current, [
    { id: "claude", enabled: true },
    { id: "codex", enabled: true },
    { id: "cursor", enabled: false }
  ]);
  assert.deepEqual(alternatives, [claudeWork, codexPersonal]);
});

test("defaultHandoverModelId, defaultHandoverPolicyId, and resolveHandoverBinding pick defaults, favorites, and matching policies", () => {
  const current: ProviderBinding = { kind: "claude", instanceId: "personal", model: "claude-opus-4-6", permissionPolicy: "full-access", reasoning: "high", connection: "subscription" };
  assert.equal(defaultHandoverModelId(codexCatalog, codexPersonal, { kind: "codex", instanceId: "personal", model: "gpt-5.4-mini" }, []), "gpt-5.4-mini");
  assert.equal(defaultHandoverModelId(codexCatalog, codexPersonal, null, [{ kind: "codex", instanceId: "personal", model: "gpt-5.4-mini" }]), "gpt-5.4-mini");
  assert.equal(defaultHandoverModelId(codexCatalog, codexPersonal, null, []), "gpt-5.4");
  assert.equal(defaultHandoverPolicyId(codexCatalog, current), "full-access");
  assert.equal(defaultHandoverPolicyId(codexCatalog, { permissionPolicy: "unknown-policy" }), "default");

  const resolved = resolveHandoverBinding({
    provider: codexPersonal,
    catalog: codexCatalog,
    currentProvider: current,
    modelId: null,
    defaults: null,
    favorites: [{ kind: "codex", instanceId: "personal", model: "gpt-5.4-mini" }],
    subagentDefault: null
  });
  assert.equal(resolved.status, "ready");
  if (resolved.status === "ready") {
    assert.deepEqual(resolved.binding, {
      kind: "codex",
      instanceId: "personal",
      model: "gpt-5.4-mini",
      permissionPolicy: "full-access",
      reasoning: null,
      connection: "subscription"
    });
  }

  const unauthenticated = resolveHandoverBinding({
    provider: codexPersonal,
    catalog: { status: "available", catalog: { ...codexCatalogData, authentication: "required" } },
    currentProvider: current,
    modelId: null,
    defaults: null,
    favorites: [],
    subagentDefault: null
  });
  assert.equal(unauthenticated.status, "blocked");
});

test("handoverProvider submits a providerChange continuation turn without disturbing unsent draft text", async () => {
  const f = threadWorkspaceFixture();
  const store = createThreadWorkspaceStore(f.deps);
  await store.refresh();
  const id = store.openThread("existing");
  assert.ok(id);
  store.setText(id, "unsent draft note");

  const nextBinding: ProviderBinding = {
    kind: "codex",
    instanceId: "personal",
    model: "gpt-5.4",
    permissionPolicy: "default",
    reasoning: null,
    connection: "subscription"
  };

  await store.handoverProvider(id, threadBinding, nextBinding, USAGE_LIMIT_HANDOVER_INSTRUCTION);

  assert.equal(f.commands.length, 1);
  const command = f.commands[0];
  assert.equal(command.kind, "submit");
  if (command.kind === "submit") {
    assert.equal(command.conversationId, "existing");
    assert.equal(command.instruction, USAGE_LIMIT_HANDOVER_INSTRUCTION);
    assert.deepEqual(command.providerChange, { expected: threadBinding, next: nextBinding });
  }
  const doc = store.snapshot().layout.documents.find((entry) => entry.id === id);
  assert.equal(doc?.text, "unsent draft note");
  assert.deepEqual(doc?.provider, nextBinding);
  assert.equal(store.snapshot().runtime[id]?.busy, false);

  await assert.rejects(() => store.handoverProvider(id, nextBinding, nextBinding, USAGE_LIMIT_HANDOVER_INSTRUCTION), /different provider/i);

  f.deps.client.execute = async () => {
    throw new ConversationAccessError({ code: "conflict", message: "Finish active work before changing providers." });
  };
  await assert.rejects(() => store.handoverProvider(id, nextBinding, threadBinding, USAGE_LIMIT_HANDOVER_INSTRUCTION), /Finish active work/);
  assert.equal(store.snapshot().runtime[id]?.busy, false);
});
