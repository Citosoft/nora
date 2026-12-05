import assert from "node:assert/strict";
import test from "node:test";
import { DIRECT_BINDING } from "@shared/bots/chats";
import { buildThreadSessionTabs } from "@/components/app/logic/thread-workspace/sessionTabs";
import type { ThreadDocument, ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";
import { threadBinding, threadBoot, threadSummary } from "./threadWorkspaceFixtures";

function makeSnapshot(overrides: Partial<ThreadWorkspaceSnapshot> = {}): ThreadWorkspaceSnapshot {
  return {
    boot: threadBoot,
    focusRevision: 0,
    unreadThreadIds: [],
    layout: { version: 1, environmentId: "local", focusedWorkspaceId: "project", activeId: null, openIds: [], documents: [], pinnedThreadIds: [] },
    summaries: [],
    runtime: {},
    loading: false,
    error: null,
    storageError: null,
    ...overrides
  };
}

function makeDocument(overrides: Partial<ThreadDocument> = {}): ThreadDocument {
  return {
    id: "doc-1",
    workspaceId: "project",
    target: { kind: "draft" },
    role: { id: "general" },
    text: "",
    provider: null,
    pending: null,
    updatedAt: "2026-11-09T10:00:00.000Z",
    ...overrides
  };
}

test("buildThreadSessionTabs attaches provider identity from saved conversations and drafts", () => {
  const savedSummary = threadSummary("conv-1");
  savedSummary.conversation.provider = { ...threadBinding, kind: "codex", connection: "subscription" };

  const savedDoc = makeDocument({ id: "doc-saved", target: { kind: "thread", conversationId: "conv-1" } });
  const readyDraftDoc = makeDocument({ id: "doc-ready", text: "Fix build" });
  const chosenDraftDoc = makeDocument({
    id: "doc-chosen",
    text: "Plan release",
    provider: { ...threadBinding, kind: "claude", connection: "api" }
  });
  const blankDraftDoc = makeDocument({ id: "doc-blank" });

  const state = makeSnapshot({
    summaries: [savedSummary],
    runtime: {
      "doc-ready": {
        busy: false,
        error: null,
        readyBinding: { ...threadBinding, kind: "codex", connection: "subscription" }
      }
    }
  });

  const tabs = buildThreadSessionTabs(state, [savedDoc, readyDraftDoc, chosenDraftDoc, blankDraftDoc], "project");
  assert.equal(tabs.length, 4);

  const [saved, readyDraft, chosenDraft, blankDraft] = tabs;
  assert.equal(saved.kind, "thread");
  assert.equal(saved.providerKind, "codex");
  assert.equal(saved.providerLabel, "Codex");
  assert.equal(saved.providerConnection, "subscription");

  assert.equal(readyDraft.kind, "thread");
  assert.equal(readyDraft.providerKind, "codex");
  assert.equal(readyDraft.providerLabel, "Codex");
  assert.equal(readyDraft.providerConnection, "subscription");

  assert.equal(chosenDraft.kind, "thread");
  assert.equal(chosenDraft.providerKind, "claude");
  assert.equal(chosenDraft.providerLabel, undefined);
  assert.equal(chosenDraft.providerConnection, "api");

  assert.equal(blankDraft.kind, "thread");
  assert.equal(blankDraft.providerKind, null);
  assert.equal(blankDraft.providerConnection, "unknown");
});

test("buildThreadSessionTabs keeps bot avatars for bot threads and suppresses synthetic provider logos on bot chats", () => {
  const botThreadSummary = threadSummary("conv-bot");
  botThreadSummary.conversation.bot = {
    botId: "bot-1",
    revision: 1,
    name: "Rex",
    role: "Engineer",
    avatar: { seed: 42 },
    binding: threadBinding,
    guidance: ""
  };

  const botThreadDoc = makeDocument({ id: "doc-bot-thread", target: { kind: "thread", conversationId: "conv-bot" } });
  const directDraftDoc = makeDocument({
    id: "doc-direct",
    direct: { botId: "nora" },
    provider: DIRECT_BINDING
  });

  const state = makeSnapshot({ summaries: [botThreadSummary] });
  const [botThreadTab, directChatTab] = buildThreadSessionTabs(state, [botThreadDoc, directDraftDoc], "project");

  assert.equal(botThreadTab.kind, "thread");
  assert.deepEqual(botThreadTab.bot, { botId: "bot-1", name: "Rex", avatar: { seed: 42 } });
  assert.equal(botThreadTab.isBotChat, false);

  assert.equal(directChatTab.kind, "thread");
  assert.equal(directChatTab.isBotChat, true);
  assert.equal(directChatTab.participants?.kind, "direct");
  assert.equal(directChatTab.providerKind, null);
});
