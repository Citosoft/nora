import assert from "node:assert/strict";
import test from "node:test";
import {
  BOT_DM_TOAST_DURATION_MS,
  buildBotDirectMessageToast,
  countUnreadBotMessages,
  selectNewDirectMessageOutcomes,
  unreadDirectMessageOutcomeIds
} from "@/components/app/logic/botDirectMessageToasts";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { InboxItem, InboxOutcomeItem } from "@shared/types/inbox/inbox.types";
import { bot } from "../shared/bots/fixtures";

const makeConversation = (id: string, overrides: Partial<Conversation> = {}): Conversation => ({
  id,
  title: "Ada",
  createdAt: "2026-12-10T00:00:00Z",
  updatedAt: "2026-12-10T00:00:00Z",
  workspace: { environmentId: "env-1", projectId: "ws-1", checkoutId: "chk-1", path: "/tmp/ws", branch: "main", access: "read" },
  provider: { kind: "claude", instanceId: "claude", model: "claude-sonnet-4-6", reasoning: null, permissionPolicy: "default" },
  parentId: null,
  nativeConversationId: null,
  archivedAt: null,
  queuePaused: false,
  direct: { botId: "ada", name: "Ada", role: "Helper", avatar: { seed: 42 }, scope: { kind: "global" }, workspaceId: "ws-1", retiredAt: null },
  ...overrides
});

const makeOutcome = (
  conversationId: string,
  runId: string,
  overrides: Partial<InboxOutcomeItem> = {},
  conversationOverrides: Partial<Conversation> = {}
): InboxOutcomeItem => ({
  kind: "outcome",
  id: `outcome:${conversationId}:${runId}`,
  workspaceId: "ws-1",
  occurredAt: "2026-12-10T00:01:00Z",
  readAt: null,
  snoozedUntil: null,
  conversation: makeConversation(conversationId, conversationOverrides),
  run: {
    id: runId,
    state: "completed",
    createdAt: "2026-12-10T00:00:30Z",
    updatedAt: "2026-12-10T00:01:00Z",
    failure: null
  },
  preview: "Hi! I'm Ada, ready to help you ship.",
  ...overrides
});

const makeBoot = (): Pick<NativeBoot, "personalization" | "sharedBots"> => ({
  personalization: {
    defaultRole: { id: "developer" },
    workspaceRoles: {},
    bots: {
      global: [bot("ada", { kind: "global" }, { name: "Ada", avatar: { seed: 42 } })],
      workspaces: {}
    }
  },
  sharedBots: []
});

test("unreadDirectMessageOutcomeIds only collects unread completed bot DM outcomes", () => {
  const items: InboxItem[] = [
    makeOutcome("dm-1", "r1"),
    makeOutcome("dm-read", "r2", { readAt: "2026-12-10T00:02:00Z" }),
    makeOutcome("dm-failed", "r3", {
      run: { id: "r3", state: "failed", createdAt: "2026-12-10T00:00:30Z", updatedAt: "2026-12-10T00:01:00Z", failure: null }
    }),
    makeOutcome("regular-thread", "r4", {}, { direct: undefined })
  ];

  assert.deepEqual([...unreadDirectMessageOutcomeIds(items)], ["outcome:dm-1:r1"]);
});

test("the Bots badge counts every device's bots, but only this computer's Nora", () => {
  const computer = { runtimeId: "daryl", name: "daryl", environment: "server" as const, online: true, ready: true };
  const nora = { direct: { ...makeConversation("n").direct!, botId: "nora" } };
  assert.equal(countUnreadBotMessages([
    { key: "a", item: makeOutcome("dm-1", "r1"), computer: null }, { key: "b", item: makeOutcome("dm-1", "r1"), computer },
    { key: "c", item: makeOutcome("n", "r2", {}, nora), computer: null }, { key: "d", item: makeOutcome("n", "r2", {}, nora), computer }
  ]), 3);
});

test("selectNewDirectMessageOutcomes announces newly arrived unread DMs and suppresses currently viewed ones without re-firing later", () => {
  const existing = makeOutcome("dm-old", "r0");
  const initialSeen = unreadDirectMessageOutcomeIds([existing]);

  const intro = makeOutcome("dm-ada", "r1");
  const viewed = makeOutcome("dm-open", "r2");

  const first = selectNewDirectMessageOutcomes([existing, intro, viewed], initialSeen, "dm-open");
  assert.deepEqual(first.arrived.map((item) => item.id), ["outcome:dm-ada:r1"]);
  assert.equal(first.nextSeen.has("outcome:dm-open:r2"), true);

  // Navigating away from dm-open must not fire a stale toast for r2.
  const afterNavigateAway = selectNewDirectMessageOutcomes([existing, intro, viewed], first.nextSeen, null);
  assert.deepEqual(afterNavigateAway.arrived, []);

  // A subsequent message in dm-open (new runId) fires once the user is no longer viewing it.
  const followUp = makeOutcome("dm-open", "r3");
  const second = selectNewDirectMessageOutcomes([existing, intro, followUp], afterNavigateAway.nextSeen, null);
  assert.deepEqual(second.arrived.map((item) => item.id), ["outcome:dm-open:r3"]);
});

test("buildBotDirectMessageToast uses the bot avatar, trims long previews, and wires the Open action", () => {
  let opened = 0;
  const longPreview = `  ${"Hello from Ada! ".repeat(15)}  `;
  const toast = buildBotDirectMessageToast(
    makeOutcome("dm-ada", "r1", { preview: longPreview }),
    makeBoot(),
    () => { opened += 1; }
  );

  assert.equal(toast.title, "Ada");
  assert.equal(toast.variant, "info");
  assert.equal(toast.placement, "bottom-right");
  assert.equal(toast.density, "comfortable");
  assert.equal(toast.durationMs, BOT_DM_TOAST_DURATION_MS);
  assert.equal(toast.dismissLabel, "Dismiss");
  assert.deepEqual(toast.icon, { kind: "bot", avatar: { seed: 42 }, label: "Ada" });
  assert.ok(toast.description && toast.description.length <= 140 && toast.description.endsWith("…"));
  assert.equal(toast.primaryAction?.label, "Open");
  assert.equal(toast.primaryAction?.icon, "none");
  toast.primaryAction?.onClick();
  assert.equal(opened, 1);
});

test("buildBotDirectMessageToast falls back to app mark for Nora and default copy when preview is empty", () => {
  const toast = buildBotDirectMessageToast(
    makeOutcome("dm-nora", "r1", { preview: "   " }, {
      title: "Nora",
      direct: { botId: "nora", name: "Nora", role: "Assistant", avatar: { seed: 0 }, scope: { kind: "global" }, workspaceId: "ws-1", retiredAt: null }
    }),
    makeBoot(),
    () => {}
  );

  assert.equal(toast.title, "Nora");
  assert.equal(toast.description, "Sent you a direct message");
  assert.deepEqual(toast.icon, { kind: "app-mark", label: "Nora" });
});
