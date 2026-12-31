import { effectiveBots } from "@shared/bots/catalog";
import { NORA_CHAT } from "@shared/bots/noraChat";
import { bindingModelName } from "@shared/providers/modelName";
import { botNavigationItem, newestFirst, noraNavigationItem, unreadDirectChatCountsByBot } from "@/components/app/logic/botNavigation";
import { remoteHostStatus } from "@/components/app/logic/remote-runtimes/hosts";
import { applyWorkThreadVisibility, buildThreadNavigation } from "@/components/app/logic/thread-workspace/navigation";
import type { BotComputer, ComputerBots, ComputerBotsInput, PlacedBot, ScopedBot } from "@/components/app/types/botList.types";
import type { BotNavigationItem } from "@/components/app/types/botNavigation.types";
import type { RemoteHostReading } from "@/components/app/types/remoteRuntimes.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import { THIS_COMPUTER_ID } from "./view";

export const THIS_COMPUTER: BotComputer = { id: THIS_COMPUTER_ID, name: "This computer", environment: "desktop", status: null, online: true };

export function botComputer(host: RemoteHostReading): BotComputer {
  const { runtimeId, name, environment, connection } = host.runtime;
  return { id: runtimeId, name, environment, status: remoteHostStatus(host)?.label ?? null, online: connection.status === "online" };
}

/** Bots available everywhere come once; those kept in a workspace come once for each listed workspace that has them. */
function scopedBots({ state: { boot }, workspaceId, workspaces }: ComputerBotsInput): ScopedBot[] {
  const { personalization: { bots }, sharedBots } = boot;
  if (workspaces === "chosen") {
    const home = boot.workspaces.find(({ id }) => id === workspaceId);
    return effectiveBots(bots, home?.id ?? null, sharedBots).map((entry) => ({ entry, home: home && entry.origin !== "global" ? { id: home.id, name: home.name } : null }));
  }
  return [...effectiveBots(bots, null, sharedBots).map((entry) => ({ entry, home: null })),
    ...boot.workspaces.flatMap(({ id, name }) => effectiveBots(bots, id, sharedBots).filter(({ origin }) => origin !== "global").map((entry) => ({ entry, home: { id, name } })))];
}

/** One computer's bots, after Nora where she is listed, with the threads each works in there. */
export function readComputerBots(input: ComputerBotsInput): ComputerBots {
  const { computer, state, workspaceId, workspaces, visibility, nora } = input;
  const every = workspaces === "all" ? buildThreadNavigation(state, null, "all") : workspaceId ? buildThreadNavigation(state, workspaceId, "all") : [];
  const listed = new Set(applyWorkThreadVisibility(every, visibility));
  const unread = unreadDirectChatCountsByBot(state.summaries, state.unreadThreadIds);
  const chatted = new Map<string, string>();
  for (const { conversation } of state.summaries) {
    if (!conversation.direct || conversation.direct.retiredAt) continue;
    const { botId } = conversation.direct;
    if (conversation.updatedAt > (chatted.get(botId) ?? "")) chatted.set(botId, conversation.updatedAt);
  }
  const scoped = scopedBots(input);
  /** Workspaces with their own version of a bot, whose threads are not the shared one's. */
  const replaced = new Set(scoped.flatMap(({ entry, home }) => home ? [`${home.id}/${entry.bot.id}`] : []));
  const place = (item: BotNavigationItem, home: PlacedBot["home"]): PlacedBot => ({
    key: `${computer.id}/${home?.id ?? ""}/${item.id}`, computer, item, home, workspaceId: home?.id ?? workspaceId,
    lastActiveAt: [chatted.get(item.id) ?? "", item.threads[0]?.updatedAt ?? ""].sort().at(-1) ?? ""
  });
  const visible = (rows: readonly ThreadNavigationRow[]): ThreadNavigationRow[] => rows.filter((row) => listed.has(row));
  const plain = nora ? every.filter((row) => !row.bot && !row.group) : [];
  return {
    computer, read: true,
    bots: [...(nora ? [place(noraNavigationItem(plain, visible(plain), nora.model, unread.get(NORA_CHAT.id) ?? 0), null)] : []),
      ...scoped.map(({ entry, home }) => {
        const rows = every.filter((row) => row.bot?.botId === entry.bot.id && (home ? row.workspaceId === home.id : !replaced.has(`${row.workspaceId}/${entry.bot.id}`)));
        return place(botNavigationItem(entry, rows, visible(rows), bindingModelName(entry.bot.binding), unread.get(entry.bot.id) ?? 0), home);
      })],
    groupChats: newestFirst([...listed].filter((row) => row.group))
  };
}
