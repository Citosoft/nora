import assert from "node:assert/strict";
import test from "node:test";
import { buildBotNavigation, buildBotThreadTree, unreadDirectChatCountsByBot } from "@/components/app/logic/botNavigation";
import { applyWorkThreadVisibility } from "@/components/app/logic/thread-workspace/navigation";
import type { ThreadNavigationRow, ThreadNavigationStatus } from "@/components/app/types/thread-workspace/ports.types";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import { bot } from "../shared/bots/fixtures";

const row = (id: string, botId: string | null, status: ThreadNavigationStatus, updatedAt: string, kind: "thread" | "draft" = "thread"): ThreadNavigationRow => ({
  id, target: kind === "thread" ? { kind, conversationId: id } : { kind, documentId: id }, title: id, workspaceId: "w", providerKind: "claude",
  bot: botId ? { botId, name: botId, avatar: { seed: 1 } } : null, status, active: false, working: false, unread: false, attention: false,
  pinned: false, selected: false, hasDraft: false, queuedCount: 0, updatedAt });

test("Nora comes first with every bot-less thread, then workspace bots, then global bots", () => {
  const bots = [
    { bot: bot("ada"), origin: "global" as const, overrides: [] },
    { bot: bot("rex", { kind: "workspace", workspaceId: "w", storage: "shared" }), origin: "shared" as const, overrides: [] }
  ];
  const rows = [row("a1", "ada", "Completed", "2026-11-01T00:00:00Z"), row("a2", "ada", "Working", "2026-11-02T00:00:00Z"), row("plain", null, "Needs input", "2026-11-03T00:00:00Z")];
  const groups = buildBotNavigation(bots, rows, "", "Nora", { noraModel: "gpt-6" });
  assert.equal(groups[0].items[0].model, "gpt-6");
  assert.equal(groups[2].items[0].model, bots[0].bot.binding.model);
  assert.deepEqual(groups.map((group) => [group.label, group.items.map((item) => item.id)]), [[null, ["nora"]], ["In Nora", ["rex"]], ["Everywhere", ["ada"]]]);
  assert.deepEqual(groups[0].items[0].threads.map((entry) => entry.id), ["plain"]);
  assert.equal(groups[0].items[0].avatar, null);
  assert.equal(groups[0].items[0].state, "waiting");
  assert.deepEqual(groups[2].items[0].threads.map((entry) => entry.id), ["a2", "a1"]);
  assert.equal(groups[2].items[0].state, "working");
  assert.equal(groups[1].items[0].state, "idle");
});

test("drafts never change a face, and search matches name or role including Nora's", () => {
  const bots = [{ bot: bot("ada", { kind: "global" }, { role: "Release manager" }), origin: "global" as const, overrides: [] }];
  const rows = [row("a1", "ada", "Working", "2026-11-01T00:00:00Z"), row("a2", "ada", "Needs approval", "2026-11-01T00:00:00Z"), row("d", "ada", "Delivery unconfirmed", "2026-11-01T00:00:00Z", "draft")];
  assert.equal(buildBotNavigation(bots, rows, "", null)[1].items[0].state, "waiting");
  assert.equal(buildBotNavigation(bots, [rows[2]], "", null)[1].items[0].state, "idle");
  assert.deepEqual(buildBotNavigation(bots, [], "release", null).map((group) => group.id), ["global"]);
  assert.deepEqual(buildBotNavigation(bots, [], "assistant", null).map((group) => group.id), ["built-in"]);
  assert.deepEqual(buildBotNavigation(bots, [], "nobody", null), []);
});

test("hidden member threads drop out of lists unless they need the user", () => {
  const rows = [row("group", null, "Completed", "2026-11-03T00:00:00Z"), { ...row("quiet", "ada", "Completed", "2026-11-02T00:00:00Z"), workThread: true },
    { ...row("waiting", "rex", "Needs approval", "2026-11-01T00:00:00Z"), workThread: true, attention: true }];
  assert.deepEqual(applyWorkThreadVisibility(rows, "visible").map((entry) => entry.id), ["group", "quiet", "waiting"]);
  assert.deepEqual(applyWorkThreadVisibility(rows, "hidden").map((entry) => entry.id), ["group", "waiting"]);
});

test("bot info finds the bot's definition, provider label and the groups it belongs to; Nora's has only its threads and notes", async () => {
  const { buildBotInfo } = await import("@/components/app/logic/botInfo");
  const ada = { bot: bot("ada"), origin: "global" as const, overrides: [] };
  const item = buildBotNavigation([ada], [], "", "Nora").flatMap((group) => group.items);
  const member = { botId: "ada", name: "Ada", avatar: { seed: 1 } };
  const rows = [{ ...row("old", null, "Completed", "2026-11-01T00:00:00Z"), group: [member] }, { ...row("new", null, "Completed", "2026-11-02T00:00:00Z"), group: [member] },
    { ...row("other", null, "Completed", "2026-11-03T00:00:00Z"), group: [{ ...member, botId: "rex" }] }];
  const info = buildBotInfo(item.find((entry) => entry.id === "ada"), [ada], rows, new Map([[ada.bot.binding.kind, "Claude"]]));
  assert.equal(info?.kind, "bot");
  if (info?.kind === "bot") assert.deepEqual([info.provider, info.groups.map((entry) => entry.id)], ["Claude", ["new", "old"]]);
  assert.equal(buildBotInfo(item.find((entry) => entry.id === "nora"), [ada], rows, new Map())?.kind, "nora");
  assert.equal(buildBotInfo(undefined, [ada], rows, new Map()), null);
});


test("bot thread trees place spawned work below its parent despite newer child activity", () => {
  const parent = row("hi", "ada", "Completed", "2026-11-01");
  const hi = { ...row("Hi", "ada", "Completed", "2026-11-03"), parentId: parent.id };
  const bye = { ...row("Bye", "ada", "Completed", "2026-11-02"), parentId: parent.id };
  const tree = buildBotThreadTree([hi, bye, parent]);
  assert.deepEqual(tree.map((node) => [node.row.id, node.children.map((child) => child.row.id)]), [["hi", ["Hi", "Bye"]]]);
  assert.deepEqual(buildBotThreadTree([hi, bye, parent], 2)[0].children.map((node) => node.row.id), ["Hi"]);
});

test("bot thread trees retain missing parents, grandchildren and cyclic links without duplicates", () => {
  const a = { ...row("a", "ada", "Completed", "2026-11-03"), parentId: "b" };
  const b = { ...row("b", "ada", "Completed", "2026-11-02"), parentId: "a" };
  const orphan = { ...row("orphan", "ada", "Completed", "2026-11-01"), parentId: "hidden" };
  const grandchild = { ...row("grandchild", "ada", "Completed", "2026-11-04"), parentId: "orphan" };
  const tree = buildBotThreadTree([grandchild, a, b, orphan]);
  assert.deepEqual(tree.map((node) => node.row.id), ["orphan", "a"]);
  assert.equal(tree[0].children[0].row.id, "grandchild");
  assert.equal(tree[1].children[0].row.id, "b");
  assert.equal(tree[1].children[0].children.length, 0);
});

test("unreadDirectChatCountsByBot counts active unread DMs per bot and ignores retired chats", () => {
  const summary = (id: string, botId: string, retiredAt?: string): ConversationSummary => ({
    conversation: {
      id,
      title: botId,
      createdAt: "2026-12-10T00:00:00Z",
      updatedAt: "2026-12-10T00:00:00Z",
      workspace: { environmentId: "env", projectId: "w", checkoutId: "chk", path: "/tmp/w", branch: "main", access: "read" },
      provider: { kind: "claude", instanceId: "claude", model: "claude-sonnet-4-6", reasoning: null, permissionPolicy: "default" },
      parentId: null,
      nativeConversationId: null,
      archivedAt: null,
      queuePaused: false,
      direct: { botId, name: botId, role: "Helper", avatar: { seed: 1 }, scope: { kind: "global" }, workspaceId: "w", retiredAt: retiredAt ?? null }
    },
    latestRun: null,
    queuedCount: 0,
    pendingRequestCount: 0
  });
  const unreadBots = unreadDirectChatCountsByBot(
    [summary("dm-ada", "ada"), summary("dm-rex-old", "rex", "2026-12-09T00:00:00Z")],
    ["dm-ada", "dm-rex-old"]
  );
  assert.deepEqual([...unreadBots.entries()], [["ada", 1]]);

  const groups = buildBotNavigation(
    [
      { bot: bot("ada"), origin: "global", overrides: [] },
      { bot: bot("rex"), origin: "global", overrides: [] }
    ],
    [],
    "",
    "Nora",
    { unreadDirectBots: unreadBots }
  );
  const byId = new Map(groups.flatMap((group) => group.items).map((item) => [item.id, item.unreadCount]));
  assert.equal(byId.get("ada"), 1);
  assert.equal(byId.get("rex"), 0);
  assert.equal(byId.get("nora"), 0);
});
