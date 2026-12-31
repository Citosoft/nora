import type { BotComputer, BotListActivity, BotListArrangement, BotListSection, BotListView, BotPlaceProps, ComputerBots, PlacedBot } from "@/components/app/types/botList.types";
import type { BotAvatarState } from "@shared/types/bots/avatar.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";

const WORKING: ReadonlySet<BotAvatarState> = new Set(["speaking", "working", "searching", "thinking"]);
const ACTIVITIES: readonly { id: BotListActivity; label: string }[] = [
  { id: "needs-you", label: "Needs you" }, { id: "working", label: "Working" }, { id: "unread", label: "Unread" }, { id: "quiet", label: "Quiet" }
];

/** Everything true of a bot now; its section is the most pressing. */
function activitiesOf({ item }: PlacedBot): BotListActivity[] {
  const now: BotListActivity[] = [...(item.state === "waiting" ? ["needs-you"] as const : []), ...(WORKING.has(item.state) ? ["working"] as const : []),
    ...(item.unreadCount > 0 ? ["unread"] as const : [])];
  return now.length ? now : ["quiet"];
}

function rowMatches(row: ThreadNavigationRow, show: BotListView["show"]): boolean {
  switch (show) {
    case "all": return true;
    case "needs-you": return row.attention;
    case "working": return row.working;
    case "unread": return row.unread;
  }
}

const isNora = ({ item }: PlacedBot): boolean => item.origin === "built-in";

function sorted(bots: readonly PlacedBot[], sort: BotListView["sort"]): PlacedBot[] {
  // Sorting is stable, so equal bots keep the order of their computers.
  const byName = (a: PlacedBot, b: PlacedBot): number => Number(isNora(b)) - Number(isNora(a)) || a.item.name.localeCompare(b.item.name, undefined, { sensitivity: "base" });
  return [...bots].sort(sort === "name" ? byName : (a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt) || byName(a, b));
}

function byWorkspace(bots: readonly PlacedBot[]): BotListSection[] {
  const homes = new Map<string, { name: string; bots: PlacedBot[] }>();
  // The same project has the same ID on every computer, so its bots come together.
  for (const bot of bots) {
    if (!bot.home) continue;
    const home = homes.get(bot.home.id) ?? { name: bot.home.name, bots: [] };
    home.bots.push(bot);
    homes.set(bot.home.id, home);
  }
  return [
    { id: "nora", label: null, computer: null, bots: bots.filter(isNora) },
    ...[...homes].map(([id, home]) => ({ id: `workspace:${id}`, label: `In ${home.name}`, computer: null, bots: home.bots })),
    { id: "everywhere", label: "Everywhere", computer: null, bots: bots.filter((bot) => !bot.home && !isNora(bot)) }
  ];
}

/** The computers the list may show under the chosen filters. */
export function listedComputers<Entry extends { computer: BotComputer }>(computers: readonly Entry[], view: Pick<BotListView, "hiddenComputers" | "offline">): Entry[] {
  return computers.filter(({ computer }) => !view.hiddenComputers.includes(computer.id) && (view.offline === "show" || computer.online));
}

/** Where a listed bot is, leaving out what its section already says. */
export function botPlace({ computer, home }: PlacedBot, section: BotListSection, mixed: boolean): BotPlaceProps {
  return { computer: mixed && !section.computer ? computer : null, workspaceName: section.id.startsWith("workspace:") ? null : home?.name ?? null };
}

export function canAddBot({ online, status }: BotComputer): boolean {
  return online && !status;
}

/** What a computer's section says while it has no bots to list. */
export function emptyComputerMessage({ online, status }: BotComputer): string {
  if (!online) return "Its bots show here once it connects.";
  if (status) return status === "Unavailable" ? "Its bots could not be read." : "Loading its bots…";
  return "No bots on this device yet.";
}

function summarise(count: number, listed: number, total: number): string {
  const bots = `${count} ${count === 1 ? "bot" : "bots"}`;
  return total < 2 ? bots : `${bots} on ${listed === total ? "all devices" : `${listed} of ${total} devices`}`;
}

/** Filters, groups and sorts every computer's bots for the sidebar and the Bots home. */
export function arrangeBots(all: readonly ComputerBots[], view: BotListView, query: string): BotListArrangement {
  const search = query.trim().toLocaleLowerCase();
  const alone = all.length < 2;
  const computers = listedComputers(all, alone ? { hiddenComputers: [], offline: "show" } : view);
  const matches = (...text: (string | undefined)[]): boolean => !search || text.join(" ").toLocaleLowerCase().includes(search);
  const place = ({ name }: BotComputer): string => alone ? "" : name;
  const found = new Map(computers.map(({ computer, bots }) => [computer.id, sorted(bots.filter((bot) =>
    matches(bot.item.name, bot.item.role, bot.home?.name, place(computer)) && (view.show === "all" || activitiesOf(bot).includes(view.show))), view.sort)]));
  const bots = sorted([...found.values()].flat(), view.sort);
  // With one computer its own section would say nothing.
  const grouping = alone && view.grouping === "computer" ? "workspace" : view.grouping;
  const filtered = search !== "" || view.show !== "all";
  const sections = ((): BotListSection[] => {
    switch (grouping) {
      case "computer": return computers.map(({ computer }) => ({ id: `computer:${computer.id}`, label: computer.name, computer, bots: found.get(computer.id) ?? [] }));
      case "workspace": return byWorkspace(bots);
      case "activity": return ACTIVITIES.map(({ id, label }) => ({ id: `activity:${id}`, label, computer: null, bots: bots.filter((bot) => activitiesOf(bot)[0] === id) }));
      case "none": return [{ id: "all", label: null, computer: null, bots }];
    }
  })();
  // A computer with nothing to list still shows its state, unless a search or filter is what emptied it.
  const shown = sections.filter((section) => section.bots.length > 0 || (section.computer !== null && !filtered));
  const groupChats = computers.map(({ computer, groupChats }) => ({ computer, rows: groupChats.filter((row) => rowMatches(row, view.show)
      && matches(row.title, ...(row.group ?? []).map((member) => member.name), place(computer))) })).filter(({ rows }) => rows.length > 0);
  return {
    sections: shown, groupChats,
    unread: grouping === "computer" ? [] : computers.filter(({ read }) => !read).map(({ computer }) => computer),
    mixed: computers.length > 1,
    summary: summarise(shown.reduce((total, section) => total + section.bots.length, 0), computers.length, all.length),
    empty: computers.length === 0 ? "no-devices" : shown.length || groupChats.length ? null : "no-matches"
  };
}
