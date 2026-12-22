import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import test from "node:test";
import type { PermissionMode, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { ClaudeAdapter } from "@main/providers/claude/adapter";
import { createClaudeLiveSession } from "@main/providers/claude/liveSession";
import { createClaudeInputQueue } from "@main/providers/claude/sdkBridge";
import { readClaudeStream } from "@main/providers/claude/readStream";
import { ExecutionHost } from "@main/execution/host";
import { ProviderRegistry } from "@main/execution/providerRegistry";
import { nativeCapabilities } from "@main/execution/providerCapabilities";
import { createThreadReferenceWriter } from "@main/execution/thread-references/writeSnapshot";
import type { ExecutionProvider } from "@main/types/execution/provider.types";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import { claudeAssistantMessage, claudeResult } from "./toolFixtures";
import { fixture, workspaceAuthority } from "./fixture";

function fakeClaudeCli() {
  const output: SDKMessage[] = [];
  let wake: (() => void) | null = null;
  let ended = false;
  const input = createClaudeInputQueue();
  void (async () => { for await (const _ of input) { /* consume prompts */ } })();
  const calls: string[] = [];
  const native = {
    async interrupt() { calls.push("interrupt"); },
    async stopTask(taskId: string) { calls.push(`stopTask:${taskId}`); },
    close() { calls.push("close"); ended = true; wake?.(); },
    async setModel(model?: string) { calls.push(`model:${model}`); },
    async setPermissionMode(mode: PermissionMode) { calls.push(`mode:${mode}`); },
    async *[Symbol.asyncIterator](): AsyncGenerator<SDKMessage> {
      for (;;) {
        const next = output.shift();
        if (next) { yield next; continue; }
        if (ended) return;
        await new Promise<void>((resolve) => { wake = resolve; });
      }
    }
  };
  return { input, calls, native,
    emit(...messages: SDKMessage[]) { output.push(...messages); const resolve = wake; wake = null; resolve?.(); } };
}

const tasksChanged = (...tasks: { id: string; description: string }[]): SDKMessage => ({
  type: "system",
  subtype: "background_tasks_changed",
  tasks: tasks.map((task) => ({ task_id: task.id, task_type: "local_bash", description: task.description })),
  uuid: randomUUID(),
  session_id: "claude-session"
});

const emptyAttachments = {
  async resolve() { return null; },
  async encodeImage() { return null; }
};

const usageLimitResult = (): SDKMessage => ({
  ...claudeResult("Rate limit exceeded"),
  is_error: true
});

test("acceptBackgroundTasks replaces the live list on the header and clears it", (t) => {
  const f = fixture(t);
  f.create();
  assert.deepEqual(f.store.header("conversation")?.backgroundTasks, []);

  f.engine.acceptBackgroundTasks({ conversationId: "conversation", tasks: [
    { id: "task-1", description: "Wait for the build", kind: "local_bash" }
  ] });
  assert.deepEqual(f.store.header("conversation")?.backgroundTasks, [
    { id: "task-1", description: "Wait for the build", kind: "local_bash" }
  ]);
  assert.deepEqual(f.snapshot().backgroundTasks, [
    { id: "task-1", description: "Wait for the build", kind: "local_bash" }
  ]);

  f.engine.acceptBackgroundTasks({ conversationId: "conversation", tasks: [
    { id: "task-1", description: "Wait for the build", kind: "local_bash" }
  ] });
  const cursor = f.store.header("conversation")?.cursor;
  f.engine.acceptBackgroundTasks({ conversationId: "conversation", tasks: [] });
  assert.deepEqual(f.store.header("conversation")?.backgroundTasks, []);
  assert.ok((f.store.header("conversation")?.cursor ?? 0) > (cursor ?? 0));
});

test("recover clears projected background tasks left from a previous process", (t) => {
  const f = fixture(t);
  f.create();
  f.engine.acceptBackgroundTasks({ conversationId: "conversation", tasks: [{ id: "task-1", description: "Dev server" }] });
  assert.equal(f.store.header("conversation")?.backgroundTasks.length, 1);
  f.restart();
  f.engine.recover();
  assert.deepEqual(f.store.header("conversation")?.backgroundTasks, []);
});

test("stop-background-task command removes one task or clears all tasks", (t) => {
  const f = fixture(t);
  f.create();
  f.engine.acceptBackgroundTasks({ conversationId: "conversation", tasks: [
    { id: "task-1", description: "Dev server", kind: "local_bash" },
    { id: "task-2", description: "Test watcher", kind: "local_bash" }
  ] });

  f.command({ kind: "stop-background-task", commandId: "stop-1", conversationId: "conversation", taskId: "task-1" });
  assert.deepEqual(f.store.header("conversation")?.backgroundTasks, [
    { id: "task-2", description: "Test watcher", kind: "local_bash" }
  ]);

  f.command({ kind: "stop-background-task", commandId: "stop-all", conversationId: "conversation" });
  assert.deepEqual(f.store.header("conversation")?.backgroundTasks, []);
});

test("stopping a background task after hitting a usage limit retires the idle Claude session and unblocks switching providers", async (t) => {
  const f = fixture(t);
  const claudeBinding: ProviderBinding = { kind: "claude", instanceId: "claude-a", model: "claude-opus", reasoning: null, permissionPolicy: "default" };
  const codexBinding: ProviderBinding = { kind: "codex", instanceId: "codex-b", model: "gpt-5", reasoning: null, permissionPolicy: "default" };

  const cli = fakeClaudeCli();
  const claude = new ClaudeAdapter({
    instanceId: claudeBinding.instanceId,
    policies: { default: "default" },
    attachments: emptyAttachments,
    discover: async () => ({ authentication: "present", models: [{ id: claudeBinding.model, name: "Opus", description: "", reasoningEfforts: [], defaultReasoningEffort: null }] }),
    now: () => "2026-12-22T01:00:00.000Z",
    nextId: randomUUID,
    open: (input) => createClaudeLiveSession({
      sessionId: input.sessionId,
      input: cli.input,
      native: cli.native,
      idleCloseMs: 60_000,
      opening: { nativeTurnId: input.nativeTurnId, instruction: input.instruction, images: input.images, model: input.model, permissionMode: input.permissionMode },
      readTurn: (source) => readClaudeStream(source, 5),
      onFollowUp: input.onFollowUp,
      onBackgroundTasksChanged: input.onBackgroundTasksChanged
    })
  });
  const codex: ExecutionProvider = {
    kind: "codex",
    instanceId: codexBinding.instanceId,
    capabilities: nativeCapabilities,
    async catalog() {
      return { status: "available", catalog: { kind: "codex", instanceId: codexBinding.instanceId, capabilities: nativeCapabilities, authentication: "present",
        models: [{ id: codexBinding.model, name: "GPT-5", description: "", reasoningEfforts: [], defaultReasoningEffort: null }],
        policies: [{ id: "default", label: "Default" }] } };
    },
    async start(execution, emit) {
      const base = { conversationId: execution.run.conversationId, runId: execution.run.id, attemptId: execution.run.attemptId };
      emit({ ...base, kind: "started", eventId: "codex-started", nativeConversationId: "codex-session", nativeTurnId: "codex-turn" });
      emit({ ...base, kind: "finished", eventId: "codex-done", status: "completed", failure: null, usage: null });
    },
    async close() {}, async interrupt() {}, async reconcile() {}, async respond() {}
  };

  const providers = new ProviderRegistry();
  providers.register(claude);
  providers.register(codex);
  const host = new ExecutionHost({
    store: f.store,
    providers,
    workspaces: workspaceAuthority,
    owner: { id: randomUUID(), processId: process.pid },
    isProcessAlive: () => true,
    now: () => "2026-12-22T01:00:00.000Z",
    nextId: randomUUID,
    writeThreadReference: createThreadReferenceWriter(join(dirname(f.path), "references")),
    onFailure: () => assert.fail("host failed")
  });
  host.start();
  try {
    await host.execute({ kind: "create", commandId: "create-1", conversationId: "conversation", title: "Thread",
      workspace: { projectId: "project-1", environmentId: "local", checkoutId: "checkout-1", path: "/tmp", branch: "main", access: "write" },
      provider: claudeBinding, parentId: null });

    const waitForRun = (runId: string, terminal: string) => new Promise<void>((resolve, reject) => {
      const off = host.subscribe({ after: f.store.cursor(), onError: reject, onEvent: (event) => {
        if (event.payload.kind === "run" && event.payload.run.id === runId && event.payload.run.state === terminal) { off(); resolve(); }
      } });
    });

    const firstFailed = waitForRun("run-1", "failed");
    await host.execute({ kind: "submit", commandId: "sub-1", conversationId: "conversation", runId: "run-1", instruction: "Run tests in background" });
    cli.emit(
      tasksChanged({ id: "bg-1", description: "Running tests" }),
      { ...claudeAssistantMessage([{ type: "text", text: "Started tests", citations: null }]), error: "rate_limit" as const },
      usageLimitResult()
    );
    await firstFailed;

    // Background task is still live after the usage-limit failure, blocking provider switching.
    assert.deepEqual(host.header("conversation")?.backgroundTasks, [{ id: "bg-1", description: "Running tests", kind: "local_bash" }]);
    const switchCommand = { kind: "submit" as const, commandId: "switch-1", conversationId: "conversation", runId: "run-2",
      instruction: "Continue on Codex", providerChange: { expected: claudeBinding, next: codexBinding } };
    await assert.rejects(host.execute(switchCommand), /Finish active work/);

    // Stopping the sole background task while idle retires the Claude process directly and clears the list.
    await host.execute({ kind: "stop-background-task", commandId: "stop-bg-1", conversationId: "conversation", taskId: "bg-1" });
    assert.ok(cli.calls.includes("close"));
    assert.ok(!cli.calls.includes("stopTask:bg-1"));
    assert.deepEqual(host.header("conversation")?.backgroundTasks, []);

    // Switching provider now succeeds immediately.
    const switchedCompleted = waitForRun("run-2", "completed");
    await host.execute({ ...switchCommand, commandId: "switch-2" });
    await switchedCompleted;
    assert.equal(host.header("conversation")?.conversation.provider.kind, "codex");
  } finally {
    await host.shutdown();
  }
});

test("stopping one of multiple idle Claude background tasks calls stopTask and keeps the other task alive", async (t) => {
  const f = fixture(t);
  const claudeBinding: ProviderBinding = { kind: "claude", instanceId: "claude-a", model: "claude-opus", reasoning: null, permissionPolicy: "default" };
  const cli = fakeClaudeCli();
  const claude = new ClaudeAdapter({
    instanceId: claudeBinding.instanceId,
    policies: { default: "default" },
    attachments: emptyAttachments,
    discover: async () => ({ authentication: "present", models: [{ id: claudeBinding.model, name: "Opus", description: "", reasoningEfforts: [], defaultReasoningEffort: null }] }),
    now: () => "2026-12-22T01:00:00.000Z",
    nextId: randomUUID,
    open: (input) => createClaudeLiveSession({
      sessionId: input.sessionId,
      input: cli.input,
      native: cli.native,
      idleCloseMs: 60_000,
      opening: { nativeTurnId: input.nativeTurnId, instruction: input.instruction, images: input.images, model: input.model, permissionMode: input.permissionMode },
      readTurn: (source) => readClaudeStream(source, 5),
      onFollowUp: input.onFollowUp,
      onBackgroundTasksChanged: input.onBackgroundTasksChanged
    })
  });
  const providers = new ProviderRegistry();
  providers.register(claude);
  const host = new ExecutionHost({
    store: f.store,
    providers,
    workspaces: workspaceAuthority,
    owner: { id: randomUUID(), processId: process.pid },
    isProcessAlive: () => true,
    now: () => "2026-12-22T01:00:00.000Z",
    nextId: randomUUID,
    onFailure: () => assert.fail("host failed")
  });
  host.start();
  try {
    await host.execute({ kind: "create", commandId: "create-1", conversationId: "conversation", title: "Thread",
      workspace: { projectId: "project-1", environmentId: "local", checkoutId: "checkout-1", path: "/tmp", branch: "main", access: "write" },
      provider: claudeBinding, parentId: null });
    const done = new Promise<void>((resolve, reject) => {
      const off = host.subscribe({ after: f.store.cursor(), onError: reject, onEvent: (event) => {
        if (event.payload.kind === "run" && event.payload.run.id === "run-1" && event.payload.run.state === "completed") { off(); resolve(); }
      } });
    });
    await host.execute({ kind: "submit", commandId: "sub-1", conversationId: "conversation", runId: "run-1", instruction: "Start two tasks" });
    cli.emit(
      tasksChanged({ id: "bg-1", description: "Dev server" }, { id: "bg-2", description: "Watcher" }),
      claudeAssistantMessage([{ type: "text", text: "Started both", citations: null }]),
      claudeResult()
    );
    await done;

    await host.execute({ kind: "stop-background-task", commandId: "stop-one", conversationId: "conversation", taskId: "bg-1" });
    assert.ok(cli.calls.includes("stopTask:bg-1"));
    assert.ok(!cli.calls.includes("close"));
    assert.deepEqual(host.header("conversation")?.backgroundTasks, [{ id: "bg-2", description: "Watcher", kind: "local_bash" }]);

    // Stopping all remaining tasks while idle closes the subprocess cleanly.
    await host.execute({ kind: "stop-background-task", commandId: "stop-all", conversationId: "conversation" });
    assert.ok(cli.calls.includes("close"));
    assert.deepEqual(host.header("conversation")?.backgroundTasks, []);
  } finally {
    await host.shutdown();
  }
});
