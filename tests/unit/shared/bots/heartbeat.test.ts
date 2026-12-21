import assert from "node:assert/strict";
import test from "node:test";
import { HEARTBEAT_OK_TOKEN, isHeartbeatOkReply } from "@shared/bots/heartbeat";
import { routinePrompt } from "@main/bots/routines/prompt";
import { DirectCoordinator } from "@main/bots/direct/coordinator";
import { claudeToolAllowed } from "@main/providers/claude/toolScope";
import type { ConversationRun, ProviderBinding, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { DirectDescriptor } from "@shared/types/bots/bots.types";
import type { ProviderUpdate } from "@main/types/execution/provider.types";
import { bot } from "./fixtures";
import { conversation } from "../../main/nora-tools/fixture";
import { fakeHost } from "../../main/bots/fakeHost";

test("isHeartbeatOkReply detects quiet tokens without swallowing substantive updates", () => {
  assert.equal(isHeartbeatOkReply("HEARTBEAT_OK"), true);
  assert.equal(isHeartbeatOkReply("`HEARTBEAT_OK`."), true);
  assert.equal(isHeartbeatOkReply("HEARTBEAT_OK — nothing urgent right now."), true);
  assert.equal(isHeartbeatOkReply("All checks green. HEARTBEAT_OK"), true);
  assert.equal(isHeartbeatOkReply("Found 2 failing CI checks on main; PR #42 needs attention."), false);
  assert.equal(isHeartbeatOkReply(""), false);
});

test("routinePrompt includes HEARTBEAT.md checklist and quiet directive when enabled", () => {
  const prompt = routinePrompt(
    { name: "Check-in", instruction: "Inspect status.", timezone: "UTC", quietWhenOk: true, useHeartbeatFile: true },
    { kind: "scheduled", scheduledFor: "2026-12-03T09:00:00.000Z" },
    "- Check failing builds"
  );
  assert.match(prompt, new RegExp(HEARTBEAT_OK_TOKEN));
  assert.match(prompt, /HEARTBEAT\.md checklist/);
  assert.match(prompt, /Check failing builds/);
});

test("DirectCoordinator suppresses chat posts on quiet HEARTBEAT_OK replies and honors bot defaultAccess", async () => {
  const readonlyBot = bot("ada", { kind: "global" }, { capabilities: { defaultAccess: "read" } });
  const ref: WorkspaceRef = { projectId: "app", environmentId: "local", checkoutId: "app", path: "/app", branch: "main", access: "read" };
  const direct: DirectDescriptor = { botId: "ada", name: "Ada", role: readonlyBot.role, avatar: readonlyBot.avatar, scope: { kind: "global" }, workspaceId: "app", retiredAt: null };
  const fake = fakeHost([readonlyBot], () => "HEARTBEAT_OK");
  const chat = conversation("dm", { title: "Ada", provider: { kind: "nora", instanceId: "direct", model: "direct", reasoning: null, permissionPolicy: "direct" }, direct });
  fake.add(chat);

  let seq = 0;
  const noraProvider: ProviderBinding = { kind: "claude", instanceId: "claude", model: "opus", reasoning: null, permissionPolicy: "default" };
  const coordinator = new DirectCoordinator({
    host: fake.host,
    nextId: () => `id${++seq}`,
    now: () => "2026-12-03T09:00:00.000Z",
    bot: () => readonlyBot,
    noraChatModel: () => null,
    noraBinding: async () => noraProvider,
    workspaces: () => [{ id: "app", name: "App", workspace: ref }],
    route: async () => ({ kind: "new", workspaceId: "app", title: "Heartbeat", done: null })
  });

  const updates: ProviderUpdate[] = [];
  const instruction = `Check status. Reply ${HEARTBEAT_OK_TOKEN} if nothing needs attention.`;
  const run = { id: "run-1", conversationId: "dm", instruction, state: "starting", attemptId: "a" } as ConversationRun;
  await coordinator.start({ snapshot: { conversation: chat, runs: [run], items: [], requests: [] } as never, run }, (update) => { updates.push(update); });

  const messages = updates.flatMap((u) => u.kind === "item" && u.item.kind === "message" ? [u.item] : []);
  assert.equal(messages.length, 0, "HEARTBEAT_OK suppresses chat reply");
  const [thread] = [...fake.conversations.values()].filter((c) => c.parentId === "dm");
  assert.equal(thread?.workspace.access, "read", "respects bot capabilities.defaultAccess");
});

test("claudeToolAllowed enforces per-bot allowedTools and disallowedTools while keeping Nora tools available", () => {
  assert.equal(claudeToolAllowed("agent", "Bash", { disallowedTools: ["Bash"] }), false);
  assert.equal(claudeToolAllowed("agent", "Read", { disallowedTools: ["Bash"] }), true);
  assert.equal(claudeToolAllowed("agent", "Edit", { allowedTools: ["Read", "Grep"] }), false);
  assert.equal(claudeToolAllowed("agent", "Read", { allowedTools: ["Read", "Grep"] }), true);
  assert.equal(claudeToolAllowed("agent", "mcp__nora__write_bot_file", { allowedTools: ["Read"] }), true);
  assert.equal(claudeToolAllowed("agent", "AskUserQuestion", { allowedTools: ["Read"] }), true);
});
