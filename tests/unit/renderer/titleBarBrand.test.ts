import assert from "node:assert/strict";
import test from "node:test";
import { SIDEBAR_MODE_STRIP_WIDTH } from "@/components/app/constants/uiLayout";
import {
  isAssistantChatVisible,
  isNoraAssistantChatDocument,
  openOrFocusAssistantChat,
  resolveAssistantChatWorkspaceId
} from "@/components/app/logic/assistantChatShortcut";
import { resolveTitleBarBrandAlignment } from "@/components/app/logic/titleBarBrandLayout";
import { createThreadWorkspaceStore } from "@/components/app/logic/thread-workspace/store";
import { NORA_BOT_ID } from "@shared/bots/catalog";
import { NORA_CHAT } from "@shared/bots/noraChat";
import { threadSummary, threadWorkspaceFixture } from "./threadWorkspaceFixtures";

test("centers the title bar brand icon on the side rail axis on Linux and Windows, and defers to traffic lights on macOS", () => {
  assert.deepEqual(resolveTitleBarBrandAlignment(false), {
    alignToSideRail: true,
    slotWidth: SIDEBAR_MODE_STRIP_WIDTH
  });
  assert.deepEqual(resolveTitleBarBrandAlignment(true), {
    alignToSideRail: false,
    slotWidth: null
  });
});

test("resolves the assistant chat workspace in priority order and ignores off-host workspaces", () => {
  const f = threadWorkspaceFixture();
  const bootWithRemote = {
    environmentId: f.deps.boot.environmentId,
    workspaces: [
      ...f.deps.boot.workspaces,
      {
        id: "remote-proj",
        name: "Remote",
        kind: "folder" as const,
        workspace: { ...f.deps.boot.workspaces[0]!.workspace, environmentId: "remote", projectId: "remote-proj" }
      }
    ]
  };

  assert.equal(resolveAssistantChatWorkspaceId(bootWithRemote, "project", "personal"), "project");
  assert.equal(resolveAssistantChatWorkspaceId(bootWithRemote, "unregistered", "project"), "project");
  assert.equal(resolveAssistantChatWorkspaceId(bootWithRemote, "remote-proj", null), "personal");
  assert.equal(resolveAssistantChatWorkspaceId(bootWithRemote, null, null), "personal");
  assert.equal(resolveAssistantChatWorkspaceId({ environmentId: "local", workspaces: [] }, null, null), null);
});

test("opens Nora assistant chat once and re-focuses it without creating duplicates across clicks and views", () => {
  const f = threadWorkspaceFixture();
  const store = createThreadWorkspaceStore(f.deps);
  let settingsClosed = 0;
  let toolsClosed = 0;
  let sidebarMode = "threads";
  const errors: string[] = [];

  const firstId = openOrFocusAssistantChat({
    store,
    activeProjectId: "project",
    settingsOpen: true,
    closeSettingsPage: () => { settingsClosed++; },
    closeTool: () => { toolsClosed++; },
    setSidebarModeBots: () => { sidebarMode = "bots"; },
    onError: (message) => { errors.push(message); }
  });

  assert.ok(firstId);
  assert.equal(settingsClosed, 1);
  assert.equal(toolsClosed, 1);
  assert.equal(sidebarMode, "bots");
  assert.deepEqual(errors, []);
  assert.equal(store.snapshot().layout.activeId, firstId);
  assert.equal(store.snapshot().layout.documents.filter((doc) => doc.direct?.botId === NORA_BOT_ID).length, 1);

  const initialRevision = store.snapshot().focusRevision;
  const secondId = openOrFocusAssistantChat({
    store,
    activeProjectId: "project",
    settingsOpen: false,
    closeSettingsPage: () => { settingsClosed++; },
    closeTool: () => { toolsClosed++; },
    setSidebarModeBots: () => { sidebarMode = "bots"; }
  });

  assert.equal(secondId, firstId);
  assert.equal(settingsClosed, 1);
  assert.equal(toolsClosed, 2);
  assert.equal(store.snapshot().layout.documents.filter((doc) => doc.direct?.botId === NORA_BOT_ID).length, 1);
  assert.equal(store.snapshot().layout.openIds.filter((id) => id === firstId).length, 1);
  assert.ok(store.snapshot().focusRevision > initialRevision);
});

test("focuses an existing saved Nora direct conversation without creating a duplicate and reopens it after closing its tab", async () => {
  const f = threadWorkspaceFixture();
  const noraSummary = threadSummary("nora-dm");
  noraSummary.conversation.direct = {
    botId: NORA_BOT_ID,
    name: NORA_CHAT.name,
    role: NORA_CHAT.role,
    avatar: NORA_CHAT.avatar,
    scope: { kind: "global" },
    workspaceId: "personal",
    retiredAt: null
  };
  f.summaries.push(noraSummary);
  const store = createThreadWorkspaceStore(f.deps);
  await store.refresh();

  const firstId = openOrFocusAssistantChat({
    store,
    activeProjectId: "project",
    settingsOpen: false,
    closeSettingsPage: () => {},
    closeTool: () => {},
    setSidebarModeBots: () => {}
  });
  assert.ok(firstId);
  assert.equal(store.snapshot().layout.activeId, firstId);
  assert.equal(store.snapshot().layout.documents.find((doc) => doc.id === firstId)?.workspaceId, "project");

  // Switch to another thread, then re-activate the shortcut: should focus the same document without duplicating.
  const plainDraftId = store.openDraft({ workspaceId: "project" });
  assert.ok(plainDraftId);
  assert.equal(store.snapshot().layout.activeId, plainDraftId);

  const refocusedId = openOrFocusAssistantChat({
    store,
    activeProjectId: "project",
    settingsOpen: false,
    closeSettingsPage: () => {},
    closeTool: () => {},
    setSidebarModeBots: () => {}
  });
  assert.equal(refocusedId, firstId);
  assert.equal(store.snapshot().layout.activeId, firstId);
  assert.equal(
    store.snapshot().layout.documents.filter(
      (doc) => doc.target.kind === "thread" && doc.target.conversationId === "nora-dm"
    ).length,
    1
  );

  // Close the tab, then activate again: reopens the same document in openIds without duplicating.
  store.closeDocument(firstId);
  assert.equal(store.snapshot().layout.openIds.includes(firstId), false);
  const reopenedId = openOrFocusAssistantChat({
    store,
    activeProjectId: "project",
    settingsOpen: false,
    closeSettingsPage: () => {},
    closeTool: () => {},
    setSidebarModeBots: () => {}
  });
  assert.equal(reopenedId, firstId);
  assert.equal(store.snapshot().layout.openIds.includes(firstId), true);
  assert.equal(store.snapshot().layout.activeId, firstId);
});

test("moves Nora assistant chat to the personal workspace when opened with no active project instead of resurrecting a closed project", () => {
  const f = threadWorkspaceFixture();
  const store = createThreadWorkspaceStore(f.deps);

  const draftId = openOrFocusAssistantChat({
    store,
    activeProjectId: "project",
    settingsOpen: false,
    closeSettingsPage: () => {},
    closeTool: () => {},
    setSidebarModeBots: () => {}
  });
  assert.ok(draftId);
  assert.equal(store.snapshot().layout.documents.find((doc) => doc.id === draftId)?.workspaceId, "project");

  store.clearWorkspaceFocus();
  assert.equal(store.snapshot().layout.focusedWorkspaceId, null);

  const reopenedId = openOrFocusAssistantChat({
    store,
    activeProjectId: null,
    settingsOpen: false,
    closeSettingsPage: () => {},
    closeTool: () => {},
    setSidebarModeBots: () => {}
  });
  assert.equal(reopenedId, draftId);
  assert.equal(store.snapshot().layout.focusedWorkspaceId, "personal");
  assert.equal(store.snapshot().layout.documents.find((doc) => doc.id === draftId)?.workspaceId, "personal");
});

test("reports visibility accurately across Nora drafts, saved chats, retired chats, and obscuring surfaces", async () => {
  const f = threadWorkspaceFixture();
  const activeDm = threadSummary("nora-active");
  activeDm.conversation.direct = {
    botId: NORA_BOT_ID,
    name: NORA_CHAT.name,
    role: NORA_CHAT.role,
    avatar: NORA_CHAT.avatar,
    scope: { kind: "global" },
    workspaceId: "personal",
    retiredAt: null
  };
  const retiredDm = threadSummary("nora-retired");
  retiredDm.conversation.direct = {
    ...activeDm.conversation.direct,
    retiredAt: "2026-11-09T10:30:00.000Z"
  };
  f.summaries.push(activeDm, retiredDm);
  const store = createThreadWorkspaceStore(f.deps);
  await store.refresh();

  const activeId = store.openThread("nora-active");
  assert.ok(activeId);
  const activeState = store.snapshot();
  assert.equal(
    isAssistantChatVisible({
      threadState: activeState,
      settingsOpen: false,
      routeOpen: false,
      globalHomeOpen: false,
      sidebarMode: "bots"
    }),
    true
  );
  assert.equal(
    isAssistantChatVisible({
      threadState: activeState,
      settingsOpen: true,
      routeOpen: false,
      globalHomeOpen: false,
      sidebarMode: "bots"
    }),
    false
  );
  assert.equal(
    isAssistantChatVisible({
      threadState: activeState,
      settingsOpen: false,
      routeOpen: true,
      globalHomeOpen: false,
      sidebarMode: "bots"
    }),
    false
  );
  assert.equal(
    isAssistantChatVisible({
      threadState: activeState,
      settingsOpen: false,
      routeOpen: false,
      globalHomeOpen: true,
      sidebarMode: "bots"
    }),
    false
  );
  assert.equal(
    isAssistantChatVisible({
      threadState: activeState,
      settingsOpen: false,
      routeOpen: false,
      globalHomeOpen: false,
      sidebarMode: "mobile"
    }),
    false
  );

  const retiredDocId = store.openThread("nora-retired");
  assert.ok(retiredDocId);
  const retiredDoc = store.snapshot().layout.documents.find((doc) => doc.id === retiredDocId) ?? null;
  assert.equal(isNoraAssistantChatDocument(store.snapshot(), retiredDoc), false);
});

test("reports an error when no workspace is available to host Nora assistant chat", () => {
  const f = threadWorkspaceFixture();
  f.deps.boot = { ...f.deps.boot, workspaces: [] };
  const store = createThreadWorkspaceStore(f.deps);
  const errors: string[] = [];

  const result = openOrFocusAssistantChat({
    store,
    activeProjectId: null,
    settingsOpen: false,
    closeSettingsPage: () => {},
    closeTool: () => {},
    setSidebarModeBots: () => {},
    onError: (message) => { errors.push(message); }
  });

  assert.equal(result, null);
  assert.equal(errors.length, 1);
});
