import { noAttachments } from "../../helpers/attachments";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { ClaudeAdapter } from "@main/providers/claude/adapter";
import { claudeSessionResumeOptions } from "@main/providers/claude/sdkBridge";
import { ClaudeStreamNormalizer } from "@main/providers/claude/streamNormalizer";
import { AcpAdapter } from "@main/providers/acp/adapter";
import { ExecutionHost } from "@main/execution/host";
import { ProviderRegistry } from "@main/execution/providerRegistry";
import { SqliteExecutionStore } from "@main/execution/sqliteStore";
import { forkedConversationTitle, resolveResumeSessionAt, sliceForkHistory } from "@main/execution/forkConversation";
import type { ClaudeFrame, ClaudeOpenInput } from "@main/types/execution/claude.types";
import type { ConversationRun, ProviderBinding, TimelineItem, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { singleTurnOpener } from "./claudeSessionFixture";

const acpAgent = join(process.cwd(), "tests/unit/main/execution/fixtures/acpAgent.cjs");
const now = () => "2026-10-21T10:00:00.000Z";
const workspace: WorkspaceRef = { environmentId: "local", projectId: "project-1", checkoutId: "checkout-1", path: "/tmp", branch: "main", access: "write" };
const discover = async () => ({ models: [], authentication: "unknown" as const });

function waitForRunState(host: ExecutionHost, conversationId: string, runId: string, state: ConversationRun["state"]): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let unsubscribe = (): void => {};
    const timer = setTimeout(() => { unsubscribe(); reject(new Error(`Timed out waiting for ${runId} -> ${state}`)); }, 5000);
    unsubscribe = host.subscribe({
      after: 0,
      conversationId,
      onError: (error) => { clearTimeout(timer); reject(error); },
      onEvent: (event) => {
        if (!settled && event.payload.kind === "run" && event.payload.run.id === runId && event.payload.run.state === state) {
          settled = true; clearTimeout(timer); unsubscribe(); resolve();
        }
      }
    });
    if (settled) unsubscribe();
  });
}

function openTestHost(t: TestContext, registry: ProviderRegistry): ExecutionHost {
  const dir = mkdtempSync(join(tmpdir(), "nora-fork-host-"));
  const store = new SqliteExecutionStore(join(dir, "execution.sqlite"), "local");
  const host = new ExecutionHost({
    store,
    providers: registry,
    workspaces: { prepare: async (ref) => ref, refresh: async (ref) => ref, verify: async () => {} },
    owner: { id: "owner-1", processId: process.pid },
    isProcessAlive: () => true,
    now,
    nextId: randomUUID,
    onFailure: () => {}
  });
  host.start();
  t.after(async () => {
    try {
      await host.shutdown();
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
  return host;
}

test("fork helpers format titles, resolve resumeSessionAt, and slice history up to the selected message", () => {
  assert.equal(forkedConversationTitle("Refactor auth"), "Refactor auth (fork)");
  assert.equal(forkedConversationTitle("Refactor auth (fork)"), "Refactor auth (fork)");

  const runs: ConversationRun[] = [
    { id: "r1", conversationId: "src", instruction: "First", state: "completed", attemptId: "a1", nativeTurnId: "user-uuid-1",
      createdAt: now(), updatedAt: now(), failure: null, usage: null, review: "ready" },
    { id: "r2", conversationId: "src", instruction: "Second", state: "running", attemptId: "a2", nativeTurnId: "user-uuid-2",
      createdAt: now(), updatedAt: now(), failure: null, usage: null, review: "pending" }
  ];
  const items: TimelineItem[] = [
    { kind: "message", id: "m1-u", runId: "r1", role: "user", text: "First", complete: true, createdAt: now() },
    { kind: "message", id: "m1-a", runId: "r1", role: "assistant", text: "Reply 1", complete: true, nativeMessageId: "asst-uuid-1", createdAt: now() },
    { kind: "message", id: "m2-u", runId: "r2", role: "user", text: "Second", complete: true, createdAt: now() },
    { kind: "message", id: "m2-a", runId: "r2", role: "assistant", text: "Reply 2", complete: true, nativeMessageId: "asst-uuid-2", createdAt: now() }
  ];

  assert.equal(resolveResumeSessionAt(items[1] as Extract<TimelineItem, { kind: "message" }>, runs), "asst-uuid-1");
  assert.equal(resolveResumeSessionAt(items[2] as Extract<TimelineItem, { kind: "message" }>, runs), "user-uuid-2");

  const sliced = sliceForkHistory("forked-1", { runs, items }, 1);
  assert.equal(sliced.runs.length, 1);
  assert.equal(sliced.runs[0].conversationId, "forked-1");
  assert.equal(sliced.runs[0].review, "unavailable");
  assert.equal(sliced.items.length, 2);
  assert.equal(sliced.items[1].kind, "message");
  assert.equal(sliced.items[1].kind === "message" ? sliced.items[1].nativeMessageId : undefined, "asst-uuid-1");

  const slicedMidTurn = sliceForkHistory("forked-2", { runs, items }, 2);
  assert.equal(slicedMidTurn.runs.length, 2);
  assert.equal(slicedMidTurn.runs[1].state, "interrupted", "active runs are normalized to interrupted in the fork");
});

test("claudeSessionResumeOptions maps new, resume, and forkSession with resumeSessionAt", () => {
  assert.deepEqual(claudeSessionResumeOptions({ sessionId: "s-new", resume: false }), { sessionId: "s-new" });
  assert.deepEqual(claudeSessionResumeOptions({ sessionId: "s-old", resume: true }), { resume: "s-old" });
  assert.deepEqual(
    claudeSessionResumeOptions({ sessionId: "s-fork", resume: false, forkFrom: { sessionId: "s-src" } }),
    { resume: "s-src", forkSession: true, sessionId: "s-fork" }
  );
  assert.deepEqual(
    claudeSessionResumeOptions({ sessionId: "s-fork", resume: false, forkFrom: { sessionId: "s-src", resumeSessionAt: "asst-uuid-1" } }),
    { resume: "s-src", forkSession: true, sessionId: "s-fork", resumeSessionAt: "asst-uuid-1" }
  );
});

test("ClaudeStreamNormalizer captures SDKAssistantMessage.uuid as nativeMessageId on text frames", () => {
  const normalizer = new ClaudeStreamNormalizer();
  const assistantMsg = {
    type: "assistant",
    uuid: "11111111-1111-4111-8111-111111111111",
    session_id: "sess-1",
    parent_tool_use_id: null,
    message: {
      id: "msg_01",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-4-6",
      stop_reason: "end_turn",
      stop_sequence: null,
      content: [{ type: "text", text: "Hello from Claude" }],
      usage: { input_tokens: 10, output_tokens: 5 }
    }
  } as unknown as SDKMessage;
  const frames = normalizer.accept(assistantMsg);
  const textFrame = frames.find((frame) => frame.kind === "text");
  assert.ok(textFrame && textFrame.kind === "text");
  assert.equal(textFrame.nativeMessageId, "11111111-1111-4111-8111-111111111111");
});

test("Claude thread fork copies history, passes forkFrom + resumeSessionAt on first turn, then resumes normally", async (t) => {
  const opened: ClaudeOpenInput[] = [];
  let assistantCounter = 0;
  const adapter = new ClaudeAdapter({
    attachments: noAttachments,
    instanceId: "account-a",
    policies: { "native-default": "default" },
    now,
    nextId: randomUUID,
    discover,
    open: singleTurnOpener((input) => {
      opened.push(input);
      assistantCounter += 1;
      const uuid = `00000000-0000-4000-8000-00000000000${assistantCounter}`;
      return {
        close() {},
        async interrupt() {},
        async *[Symbol.asyncIterator](): AsyncGenerator<ClaudeFrame> {
          yield { kind: "init", eventId: `init-${assistantCounter}`, sessionId: input.sessionId };
          yield { kind: "text", eventId: `text-${assistantCounter}`, nativeId: `msg-${assistantCounter}`, nativeMessageId: uuid, text: `Reply ${assistantCounter}`, complete: true };
          yield { kind: "finished", eventId: `fin-${assistantCounter}`, status: "completed", failure: null, usage: { inputTokens: 10, outputTokens: 5 } };
        }
      };
    })
  });
  const registry = new ProviderRegistry();
  registry.register(adapter);
  const host = openTestHost(t, registry);
  const claudeBinding: ProviderBinding = { kind: "claude", instanceId: "account-a", model: "claude-sonnet-4-6", reasoning: null, permissionPolicy: "native-default" };

  await host.execute({ kind: "create", commandId: "c1", conversationId: "src-conv", title: "Original", workspace, provider: claudeBinding, parentId: null });
  const r1Done = waitForRunState(host, "src-conv", "r1", "completed");
  await host.execute({ kind: "submit", commandId: "s1", conversationId: "src-conv", runId: "r1", instruction: "First question" });
  await r1Done;

  const r2Done = waitForRunState(host, "src-conv", "r2", "completed");
  await host.execute({ kind: "submit", commandId: "s2", conversationId: "src-conv", runId: "r2", instruction: "Second question" });
  await r2Done;

  const page = host.conversationHistory({ conversationId: "src-conv", scope: "timeline", limit: 50 });
  assert.equal(page.scope, "timeline");
  const firstAssistant = page.scope === "timeline"
    ? page.items.find((item) => item.kind === "message" && item.role === "assistant" && item.text === "Reply 1")
    : undefined;
  assert.ok(firstAssistant && firstAssistant.kind === "message");
  assert.equal(firstAssistant.nativeMessageId, "00000000-0000-4000-8000-000000000001");

  const sourceNativeId = host.header("src-conv")?.conversation.nativeConversationId;
  assert.ok(sourceNativeId);

  // Fork from the first assistant message (excludes turn 2).
  await host.execute({ kind: "fork", commandId: "f1", conversationId: "forked-conv", sourceConversationId: "src-conv", itemId: firstAssistant.id });
  const forkedHeader = host.header("forked-conv");
  assert.ok(forkedHeader);
  assert.equal(forkedHeader.conversation.parentId, "src-conv");
  assert.equal(forkedHeader.conversation.title, "Original (fork)");
  assert.equal(forkedHeader.conversation.nativeConversationId, null);
  assert.deepEqual(forkedHeader.conversation.pendingFork, {
    sourceNativeConversationId: sourceNativeId,
    resumeSessionAt: "00000000-0000-4000-8000-000000000001"
  });

  const forkedHistory = host.conversationHistory({ conversationId: "forked-conv", scope: "timeline", limit: 50 });
  assert.equal(forkedHistory.scope, "timeline");
  if (forkedHistory.scope === "timeline") {
    assert.deepEqual(
      forkedHistory.items.filter((i) => i.kind === "message").map((i) => i.text),
      ["First question", "Reply 1"]
    );
  }

  // First turn on the forked conversation passes forkFrom + resumeSessionAt and binds a new nativeConversationId.
  const fTurn1 = waitForRunState(host, "forked-conv", "fr1", "completed");
  await host.execute({ kind: "submit", commandId: "fs1", conversationId: "forked-conv", runId: "fr1", instruction: "Alternate path" });
  await fTurn1;

  const forkOpen = opened[2];
  assert.equal(forkOpen.resume, false);
  assert.deepEqual(forkOpen.forkFrom, { sessionId: sourceNativeId, resumeSessionAt: "00000000-0000-4000-8000-000000000001" });
  assert.notEqual(forkOpen.sessionId, sourceNativeId);

  const afterFirstForkTurn = host.header("forked-conv")?.conversation;
  assert.equal(afterFirstForkTurn?.nativeConversationId, forkOpen.sessionId);
  assert.equal(afterFirstForkTurn?.pendingFork, undefined);

  // Second turn on the forked conversation resumes normally without forkFrom.
  const fTurn2 = waitForRunState(host, "forked-conv", "fr2", "completed");
  await host.execute({ kind: "submit", commandId: "fs2", conversationId: "forked-conv", runId: "fr2", instruction: "Follow up on fork" });
  await fTurn2;

  const followUpOpen = opened[3];
  assert.equal(followUpOpen.resume, true);
  assert.equal(followUpOpen.sessionId, forkOpen.sessionId);
  assert.equal(followUpOpen.forkFrom, undefined);
});

test("ACP adapter advertises fork capability and forks via session/fork", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nora-acp-fork-"));
  const log = join(dir, "calls.log");
  const adapter = new AcpAdapter({
    attachments: noAttachments,
    kind: "opencode",
    instanceId: "local",
    label: "OpenCode",
    executable: process.execPath,
    args: [acpAgent],
    environment: { NORA_ACP_FIXTURE_MODE: "fork", NORA_ACP_FIXTURE_LOG: log },
    now,
    setupTimeoutMs: 5000
  });
  const registry = new ProviderRegistry();
  registry.register(adapter);
  const host = openTestHost(t, registry);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const acpBinding: ProviderBinding = { kind: "opencode", instanceId: "local", model: "m2", reasoning: "high", permissionPolicy: "code" };

  const catalog = await host.catalog("opencode", "local", workspace);
  assert.equal(catalog.status, "available");
  if (catalog.status === "available") assert.equal(catalog.catalog.capabilities.fork, true);

  await host.execute({ kind: "create", commandId: "ac1", conversationId: "acp-src", title: "ACP Thread", workspace, provider: acpBinding, parentId: null });
  const r1Done = waitForRunState(host, "acp-src", "ar1", "completed");
  await host.execute({ kind: "submit", commandId: "as1", conversationId: "acp-src", runId: "ar1", instruction: "Hello ACP" });
  await r1Done;

  const page = host.conversationHistory({ conversationId: "acp-src", scope: "timeline", limit: 50 });
  const assistant = page.scope === "timeline" ? page.items.find((item) => item.kind === "message" && item.role === "assistant") : undefined;
  assert.ok(assistant);

  await host.execute({ kind: "fork", commandId: "af1", conversationId: "acp-fork", sourceConversationId: "acp-src", itemId: assistant.id });
  const forked = host.header("acp-fork")?.conversation;
  assert.ok(forked);
  assert.equal(forked.nativeConversationId, "forked-from-session-1");
  assert.equal(forked.pendingFork, undefined);

  // Subsequent turn on the forked ACP conversation resumes the forked sessionId.
  const r2Done = waitForRunState(host, "acp-fork", "ar2", "completed");
  await host.execute({ kind: "submit", commandId: "as2", conversationId: "acp-fork", runId: "ar2", instruction: "Continue on fork" });
  await r2Done;

  const calls = readFileSync(log, "utf8").trim().split("\n");
  assert.ok(calls.some((line) => line.startsWith("fork:") && line.includes('"sessionId":"session-1"')));
  assert.ok(calls.some((line) => line.startsWith("resume:") && line.includes('"sessionId":"forked-from-session-1"')));
});

test("ACP adapter without fork capability reports fork=false and rejects fork commands", async (t) => {
  const adapter = new AcpAdapter({
    attachments: noAttachments,
    kind: "opencode",
    instanceId: "local",
    label: "OpenCode",
    executable: process.execPath,
    args: [acpAgent],
    environment: { NORA_ACP_FIXTURE_MODE: "stream" },
    now,
    setupTimeoutMs: 5000
  });
  const registry = new ProviderRegistry();
  registry.register(adapter);
  const host = openTestHost(t, registry);
  const acpBinding: ProviderBinding = { kind: "opencode", instanceId: "local", model: "m2", reasoning: "high", permissionPolicy: "code" };

  const catalog = await host.catalog("opencode", "local", workspace);
  assert.equal(catalog.status, "available");
  if (catalog.status === "available") assert.equal(catalog.catalog.capabilities.fork, false);

  await host.execute({ kind: "create", commandId: "c1", conversationId: "no-fork-src", title: "No Fork", workspace, provider: acpBinding, parentId: null });
  const r1Done = waitForRunState(host, "no-fork-src", "r1", "completed");
  await host.execute({ kind: "submit", commandId: "s1", conversationId: "no-fork-src", runId: "r1", instruction: "Hi" });
  await r1Done;

  const page = host.conversationHistory({ conversationId: "no-fork-src", scope: "timeline", limit: 50 });
  const assistant = page.scope === "timeline" ? page.items.find((item) => item.kind === "message" && item.role === "assistant") : undefined;
  assert.ok(assistant);

  await assert.rejects(
    host.execute({ kind: "fork", commandId: "f1", conversationId: "no-fork-out", sourceConversationId: "no-fork-src", itemId: assistant.id }),
    /does not support native session forking/
  );
});
