import assert from "node:assert/strict";
import test from "node:test";
import { DIRECT_BINDING, GROUP_BINDING } from "@shared/bots/chats";
import { previousWorkspaceProvider } from "@/components/app/logic/thread-workspace/previousProvider";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import { claudeProvider, codexProvider, pickerWorkspace } from "./modelPickerFixtures";
import { threadSummary, threadWorkspaceFixture } from "./threadWorkspaceFixtures";

test("previousWorkspaceProvider picks the most recently updated thread in that workspace, including settled threads", async () => {
  const f = threadWorkspaceFixture();
  f.deps.boot = { ...f.deps.boot, providers: [codexProvider, claudeProvider] };
  const older = threadSummary("older");
  older.conversation.updatedAt = "2026-11-09T10:00:00.000Z";
  older.conversation.provider = { kind: "codex", instanceId: "account", model: "first", permissionPolicy: "read", reasoning: null };

  const newer = threadSummary("newer");
  newer.conversation.updatedAt = "2026-11-09T12:00:00.000Z";
  newer.conversation.archivedAt = "2026-11-09T12:05:00.000Z";
  newer.conversation.provider = { kind: "claude", instanceId: "account", model: "second", permissionPolicy: "write", reasoning: "high" };

  const otherWorkspace = threadSummary("other-workspace");
  otherWorkspace.conversation.workspace = { ...pickerWorkspace, projectId: "project", path: "/project" };
  otherWorkspace.conversation.updatedAt = "2026-11-09T13:00:00.000Z";
  otherWorkspace.conversation.provider = { kind: "codex", instanceId: "account", model: "second", permissionPolicy: "write", reasoning: "low" };

  f.summaries.splice(0, f.summaries.length, older, newer, otherWorkspace);
  const store = createThreadWorkspaceStore(f.deps);
  await store.refresh();

  assert.deepEqual(previousWorkspaceProvider(store.snapshot(), "personal"), newer.conversation.provider);
  assert.deepEqual(previousWorkspaceProvider(store.snapshot(), "project"), otherWorkspace.conversation.provider);
});

test("previousWorkspaceProvider ignores chats, bots, workers, workflows, app builders and child threads", async () => {
  const f = threadWorkspaceFixture();
  f.deps.boot = { ...f.deps.boot, providers: [codexProvider, claudeProvider] };
  const base = threadSummary("regular");
  base.conversation.updatedAt = "2026-11-09T10:00:00.000Z";
  base.conversation.provider = { kind: "claude", instanceId: "account", model: "first", permissionPolicy: "write", reasoning: "high" };

  const direct = threadSummary("direct");
  direct.conversation.updatedAt = "2026-11-09T11:00:00.000Z";
  direct.conversation.direct = { botId: "bot-1", name: "Bot", role: "Helper", avatar: { seed: 1 }, scope: { kind: "global" }, workspaceId: "personal", retiredAt: null };
  direct.conversation.provider = { ...DIRECT_BINDING };

  const group = threadSummary("group");
  group.conversation.updatedAt = "2026-11-09T12:00:00.000Z";
  group.conversation.group = {
    members: [
      { botId: "bot-1", name: "Bot 1", role: "Helper", avatar: { seed: 1 } },
      { botId: "bot-2", name: "Bot 2", role: "Reviewer", avatar: { seed: 2 } }
    ],
    writer: null,
    lead: null,
    hopLimit: 4
  };
  group.conversation.provider = { ...GROUP_BINDING };

  const worker = threadSummary("worker");
  worker.conversation.updatedAt = "2026-11-09T13:00:00.000Z";
  worker.conversation.source = { kind: "worker" };
  worker.conversation.parentId = "regular";

  const appBuilder = threadSummary("app-builder");
  appBuilder.conversation.updatedAt = "2026-11-09T14:00:00.000Z";
  appBuilder.conversation.source = { kind: "app", appId: "app-1" };

  const workflow = threadSummary("workflow");
  workflow.conversation.updatedAt = "2026-11-09T15:00:00.000Z";
  workflow.conversation.source = { kind: "workflow", projectId: "personal", runId: "run-1", stageId: "stage-1" };

  const botThread = threadSummary("bot");
  botThread.conversation.updatedAt = "2026-11-09T16:00:00.000Z";
  botThread.conversation.bot = {
    botId: "bot-1", revision: 1, name: "Bot", role: "Helper", avatar: { seed: 1 }, guidance: "Be helpful",
    binding: { kind: "codex", instanceId: "account", model: "second", reasoning: null, permissionPolicy: null }
  };

  f.summaries.splice(0, f.summaries.length, base, direct, group, worker, appBuilder, workflow, botThread);
  const store = createThreadWorkspaceStore(f.deps);
  await store.refresh();

  assert.deepEqual(previousWorkspaceProvider(store.snapshot(), "personal"), base.conversation.provider);
});

test("previousWorkspaceProvider returns null when the previous thread's provider is no longer configured", async () => {
  const f = threadWorkspaceFixture();
  const latest = threadSummary("latest");
  latest.conversation.provider = { kind: "claude", instanceId: "account", model: "first", permissionPolicy: "write", reasoning: "high" };
  f.summaries.splice(0, f.summaries.length, latest);
  const store = createThreadWorkspaceStore(f.deps);
  await store.refresh();

  assert.equal(previousWorkspaceProvider(store.snapshot(), "personal"), null);
});

test("previousWorkspaceProvider picks up a just-submitted thread before summaries refresh", async () => {
  const f = threadWorkspaceFixture();
  f.summaries.length = 0;
  const store = createThreadWorkspaceStore(f.deps);
  const id = store.openDraft({ workspaceId: "project", text: "Start work" });
  assert.ok(id);
  const binding = { kind: "codex" as const, instanceId: "account", model: "first", permissionPolicy: "write", reasoning: "high" };
  store.setBinding(id, binding, "inherited");
  await store.submit(id);

  assert.deepEqual(previousWorkspaceProvider(store.snapshot(), "project"), binding);
});
