import { bindingModelName } from "@shared/providers/modelName";
import { NORA_CHAT } from "@shared/bots/noraChat";
import { botAvatarStateForStatus } from "./botThreads";
import type { EffectiveBot } from "@shared/types/bots/bots.types";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { BotAvatarState } from "@/components/app/types/botAvatar.types";
import type { BotNavigationGroup, BotNavigationItem, BotNavigationOptions, BotThreadNode } from "@/components/app/types/botNavigation.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";

const URGENCY: readonly BotAvatarState[] = ["waiting", "speaking", "working", "searching", "thinking", "failed", "idle"];
const NO_UNREAD_BOTS: ReadonlyMap<string, number> = new Map();

/** Unread direct-message count per bot for active (non-retired) direct chats. */
export function unreadDirectChatCountsByBot(
  summaries: readonly ConversationSummary[],
  unreadThreadIds: readonly string[]
): Map<string, number> {
  if (!unreadThreadIds.length) return new Map();
  const unread = new Set(unreadThreadIds);
  const counts = new Map<string, number>();
  for (const { conversation } of summaries) {
    if (conversation.direct && !conversation.direct.retiredAt && unread.has(conversation.id)) {
      counts.set(conversation.direct.botId, (counts.get(conversation.direct.botId) ?? 0) + 1);
    }
  }
  return counts;
}

function aggregateState(threads: readonly ThreadNavigationRow[]): BotAvatarState {
  const states = new Set(threads.filter((row) => row.target.kind === "thread").map((row) => botAvatarStateForStatus(row.status)));
  return URGENCY.find((state) => states.has(state)) ?? "idle";
}

const newestFirst = (rows: readonly ThreadNavigationRow[]): ThreadNavigationRow[] => [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

/** Nora first (its threads are every thread without a bot or group), then the workspace's own bots, then global ones. */
export function buildBotNavigation(
  bots: readonly EffectiveBot[],
  rows: readonly ThreadNavigationRow[],
  query: string,
  workspaceName: string | null,
  { noraModel = null, unreadDirectBots = NO_UNREAD_BOTS }: BotNavigationOptions = {}
): BotNavigationGroup[] {
  const search = query.trim().toLocaleLowerCase();
  const matches = (name: string, role: string): boolean => !search || `${name} ${role}`.toLocaleLowerCase().includes(search);
  const noraThreads = newestFirst(rows.filter((row) => !row.bot && !row.group));
  const nora: BotNavigationItem = { ...NORA_CHAT, avatar: null, model: noraModel, origin: "built-in", threads: noraThreads, state: aggregateState(noraThreads), unreadCount: unreadDirectBots.get(NORA_CHAT.id) ?? 0 };
  const items = bots.filter(({ bot }) => matches(bot.name, bot.role)).map(({ bot, origin }): BotNavigationItem => {
    const threads = newestFirst(rows.filter((row) => row.bot?.botId === bot.id));
    return { id: bot.id, name: bot.name, role: bot.role, avatar: bot.avatar, model: bindingModelName(bot.binding), origin, threads, state: aggregateState(threads), unreadCount: unreadDirectBots.get(bot.id) ?? 0 };
  });
  const local = items.filter((item) => item.origin !== "global");
  const global = items.filter((item) => item.origin === "global");
  return [
    ...(matches(nora.name, nora.role) ? [{ id: "built-in" as const, label: null, items: [nora] }] : []),
    ...(local.length ? [{ id: "workspace" as const, label: workspaceName ? `In ${workspaceName}` : "This workspace", items: local }] : []),
    ...(global.length ? [{ id: "global" as const, label: "Everywhere", items: global }] : [])
  ];
}

/** Every bot, Nora included, opens its one chat. */
export function botStartLabel(item: Pick<BotNavigationItem, "name">): string {
  return `Message ${item.name}`;
}

/** Keep children beside their parent even when activity sorting puts a child first; missing parents remain visible as roots. */
export function buildBotThreadTree(rows: readonly ThreadNavigationRow[], limit = Infinity): BotThreadNode[] {
  const ids = new Set(rows.map((row) => row.id));
  const children = new Map<string, ThreadNavigationRow[]>();
  const roots: ThreadNavigationRow[] = [];
  for (const row of rows) {
    if (!row.parentId || row.parentId === row.id || !ids.has(row.parentId)) roots.push(row);
    else {
      const siblings = children.get(row.parentId) ?? [];
      siblings.push(row);
      children.set(row.parentId, siblings);
    }
  }
  const visited = new Set<string>();
  const visit = (row: ThreadNavigationRow): BotThreadNode[] => {
    if (visited.has(row.id) || visited.size >= limit) return [];
    visited.add(row.id);
    return [{ row, children: (children.get(row.id) ?? []).flatMap(visit) }];
  };
  // The second pass retains malformed cycles without duplicating nodes or looping forever.
  return [...roots.flatMap(visit), ...rows.flatMap(visit)];
}
