import assert from "node:assert/strict";
import test from "node:test";
import { arrangeBots, botPlace } from "@/components/app/logic/bot-list/arrange";
import { readComputerBots, THIS_COMPUTER } from "@/components/app/logic/bot-list/computerBots";
import { DEFAULT_BOT_LIST_VIEW, isBotListViewChanged } from "@/components/app/logic/bot-list/view";
import { parseSidebarPreferences } from "@/components/app/logic/workspace-navigation/preferences";
import type { BotComputer, BotListView, ComputerBots, PlacedBot } from "@/components/app/types/botList.types";
import type { BotNavigationItem } from "@/components/app/types/botNavigation.types";
import type { ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";
import { bot } from "../shared/bots/fixtures";
import { conversation } from "../main/nora-tools/fixture";
import { snapshotBot } from "@shared/bots/snapshot";
import type { Conversation } from "@shared/types/conversation/contracts.types";

const daryl: BotComputer = { id: "daryl", name: "daryl", environment: "server", status: null, online: true };
const studio: BotComputer = { id: "studio", name: "Studio", environment: "desktop", status: "Offline", online: false };

const placed = (computer: BotComputer, id: string, item: Partial<BotNavigationItem> = {}, home: PlacedBot["home"] = null, lastActiveAt = ""): PlacedBot => ({
  key: `${computer.id}/${home?.id ?? ""}/${id}`, computer, home, workspaceId: home?.id ?? "w", lastActiveAt,
  item: { id, name: id, role: "", avatar: null, model: null, origin: id === "Nora" ? "built-in" : home ? "private" : "global", threads: [], state: "idle", unreadCount: 0, ...item } });
const reading = (computer: BotComputer, ...bots: PlacedBot[]): ComputerBots => ({ computer, read: true, bots, groupChats: [] });
const all = [
  reading(THIS_COMPUTER, placed(THIS_COMPUTER, "Nora"), placed(THIS_COMPUTER, "Rex", { state: "working" }, { id: "w", name: "Site" }, "2"), placed(THIS_COMPUTER, "Ada", { unreadCount: 2 }, null, "1")),
  reading(daryl, placed(daryl, "Cleo", { state: "waiting" }, null, "3"), placed(daryl, "Bix", {}, { id: "w", name: "Site" })),
  reading(studio, placed(studio, "Moss"))
];
const arrange = (view: Partial<BotListView> = {}, query = "", computers = all) => {
  const { sections } = arrangeBots(computers, { ...DEFAULT_BOT_LIST_VIEW, ...view }, query);
  return sections.map((section) => [section.label, section.bots.map((entry) => entry.key)]);
};

test("bots are grouped by device to begin with, Nora first on this computer", () => {
  assert.deepEqual(arrange(), [["This computer", ["local//Nora", "local//Ada", "local/w/Rex"]], ["daryl", ["daryl/w/Bix", "daryl//Cleo"]], ["Studio", ["studio//Moss"]]]);
});

test("devices can be left out one by one or while offline", () => {
  assert.deepEqual(arrange({ hiddenComputers: ["local"] }).map(([label]) => label), ["daryl", "Studio"]);
  assert.deepEqual(arrange({ offline: "hide" }).map(([label]) => label), ["This computer", "daryl"]);
  assert.deepEqual(arrange({ hiddenComputers: ["local", "daryl", "studio"] }), []);
});

test("one computer alone needs no device section, and ignores a saved choice that would hide it", () => {
  assert.deepEqual(arrange({ hiddenComputers: ["local"] }, "", [all[0]]), [[null, ["local//Nora"]], ["In Site", ["local/w/Rex"]], ["Everywhere", ["local//Ada"]]]);
  assert.equal(arrangeBots([all[0]], DEFAULT_BOT_LIST_VIEW, "").mixed, false);
});

test("grouping by workspace brings the same project together from every device", () => {
  assert.deepEqual(arrange({ grouping: "workspace", offline: "hide" }), [[null, ["local//Nora"]], ["In Site", ["daryl/w/Bix", "local/w/Rex"]], ["Everywhere", ["local//Ada", "daryl//Cleo"]]]);
});

test("grouping by activity puts what needs the user first, and Show keeps only that", () => {
  assert.deepEqual(arrange({ grouping: "activity", offline: "hide" }), [["Needs you", ["daryl//Cleo"]], ["Working", ["local/w/Rex"]], ["Unread", ["local//Ada"]], ["Quiet", ["local//Nora", "daryl/w/Bix"]]]);
  assert.deepEqual(arrange({ show: "working" }), [["This computer", ["local/w/Rex"]]]);
  assert.deepEqual(arrange({ show: "unread", grouping: "none" }), [[null, ["local//Ada"]]]);
});

test("sorting by activity goes across devices", () => {
  assert.deepEqual(arrange({ grouping: "none", sort: "recent", offline: "hide" })[0][1], ["daryl//Cleo", "local/w/Rex", "local//Ada", "local//Nora", "daryl/w/Bix"]);
});

test("search finds a bot by name, workspace or device, and drops empty devices", () => {
  assert.deepEqual(arrange({}, "bix"), [["daryl", ["daryl/w/Bix"]]]);
  assert.deepEqual(arrange({}, "DARYL"), [["daryl", ["daryl/w/Bix", "daryl//Cleo"]]]);
  assert.deepEqual(arrange({}, "site").map(([label]) => label), ["This computer", "daryl"]);
});

test("a device not read yet has its own section, or is named beside other groupings", () => {
  const waiting: ComputerBots = { computer: { ...studio, status: "Connecting…" }, read: false, bots: [], groupChats: [] };
  assert.deepEqual(arrange({}, "", [all[0], waiting]).at(-1), ["Studio", []]);
  const other = arrangeBots([all[0], waiting], { ...DEFAULT_BOT_LIST_VIEW, grouping: "none" }, "");
  assert.deepEqual(other.unread.map(({ name }) => name), ["Studio"]);
});

const state = {
  boot: { environmentId: "local", workspaces: [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }], sharedBots: [], personalization: { bots: { global: [bot("ada")], workspaces: {
    b: { private: [bot("ada", { kind: "workspace", workspaceId: "b", storage: "private" }), bot("rex", { kind: "workspace", workspaceId: "b", storage: "private" })], hidden: [] } } } } },
  layout: { documents: [], openIds: [], activeId: null, focusedWorkspaceId: "a", pinnedThreadIds: [] }, summaries: [], runtime: {}, unreadThreadIds: []
} as unknown as ThreadWorkspaceSnapshot;

test("every workspace's own bots are listed once each, or only the chosen workspace's", () => {
  const read = (workspaces: BotListView["workspaces"], workspaceId = "a") => readComputerBots({ computer: daryl, state, workspaceId, workspaces, visibility: "visible", nora: { model: null } }).bots
    .map(({ item, home, workspaceId: opensIn }) => [item.id, home?.name ?? null, opensIn]);
  assert.deepEqual(read("all"), [["nora", null, "a"], ["ada", null, "a"], ["ada", "Beta", "b"], ["rex", "Beta", "b"]]);
  assert.deepEqual(read("chosen"), [["nora", null, "a"], ["ada", null, "a"]]);
  assert.deepEqual(read("chosen", "b"), [["nora", null, "b"], ["ada", "Beta", "b"], ["rex", "Beta", "b"]]);
});

test("another computer's Nora is left out, and its plain threads go to no bot", () => {
  const { bots } = readComputerBots({ computer: daryl, state, workspaceId: "a", workspaces: "chosen", visibility: "visible", nora: null });
  assert.deepEqual(bots.map(({ item }) => item.id), ["ada"]);
});

test("threads go to the bot of the workspace they are in", () => {
  const ada = snapshotBot(bot("ada"));
  const inWorkspace = (id: string, projectId: string, extra: Partial<Conversation> = {}) => {
    const entry = conversation(id, { bot: ada, ...extra });
    return { conversation: { ...entry, workspace: { ...entry.workspace, projectId } }, latestRun: null, queuedCount: 0, pendingRequestCount: 0 };
  };
  const summaries = [inWorkspace("one", "a"), inWorkspace("two", "b"), inWorkspace("plain", "b", { bot: undefined })];
  const threads = (workspaces: BotListView["workspaces"]) => readComputerBots({ computer: daryl, state: { ...state, summaries }, workspaceId: "a", workspaces, visibility: "visible", nora: { model: null } }).bots
    .map(({ item, home }) => [item.id, home?.id ?? null, item.threads.map(({ id }) => id)]);
  assert.deepEqual(threads("all"), [["nora", null, ["plain"]], ["ada", null, ["one"]], ["ada", "b", ["two"]], ["rex", "b", []]]);
  assert.deepEqual(threads("chosen"), [["nora", null, []], ["ada", null, ["one"]]]);
});

test("the list says how many bots it shows, from where, and why it is empty", () => {
  const read = (view: Partial<BotListView>, query = "", computers = all) => { const { summary, empty } = arrangeBots(computers, { ...DEFAULT_BOT_LIST_VIEW, ...view }, query); return [summary, empty]; };
  assert.deepEqual(read({}), ["6 bots on all devices", null]);
  assert.deepEqual(read({ hiddenComputers: ["daryl", "studio"] }), ["3 bots on 1 of 3 devices", null]);
  assert.deepEqual(read({}, "bix"), ["1 bot on all devices", null]);
  assert.deepEqual(read({}, "nobody"), ["0 bots on all devices", "no-matches"]);
  assert.deepEqual(read({ hiddenComputers: ["local", "daryl", "studio"] }), ["0 bots on 0 of 3 devices", "no-devices"]);
  assert.deepEqual(read({}, "", [all[0]]), ["3 bots", null]);
});

test("a bot's place leaves out what its section says", () => {
  const place = (grouping: BotListView["grouping"]) => {
    const { sections, mixed } = arrangeBots(all, { ...DEFAULT_BOT_LIST_VIEW, grouping }, "bix");
    const { computer, workspaceName } = botPlace(sections[0].bots[0], sections[0], mixed);
    return [computer?.name ?? null, workspaceName];
  };
  assert.deepEqual(place("computer"), [null, "Site"]);
  assert.deepEqual(place("workspace"), ["daryl", null]);
  assert.deepEqual(place("none"), ["daryl", "Site"]);
});

test("the view is saved with the sidebar, and a damaged choice falls back alone", () => {
  const saved = (botList: unknown) => parseSidebarPreferences(JSON.stringify({ pinnedWorkspaceIds: ["w"], toolPins: {}, botList })).botList;
  const view: BotListView = { ...DEFAULT_BOT_LIST_VIEW, hiddenComputers: ["daryl"], grouping: "activity", folded: ["groups"] };
  assert.deepEqual(saved(view), view);
  assert.deepEqual(saved({ ...view, grouping: "colour" }), { ...view, grouping: "computer" });
  assert.deepEqual(saved(undefined), DEFAULT_BOT_LIST_VIEW);
  assert.equal(isBotListViewChanged({ ...DEFAULT_BOT_LIST_VIEW, folded: ["groups"] }), false);
  assert.equal(isBotListViewChanged(view), true);
});
