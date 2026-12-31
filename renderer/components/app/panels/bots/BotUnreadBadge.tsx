import type { BotNavigationItem } from "@/components/app/types/botNavigation.types";

/** How many of a bot's direct messages are unread; nothing when all are read. */
export function BotUnreadBadge({ unreadCount }: Pick<BotNavigationItem, "unreadCount">) {
  if (unreadCount === 0) return null;
  return <span role="img" aria-label={`${unreadCount} unread direct ${unreadCount === 1 ? "message" : "messages"}`}
    className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold tabular-nums leading-none text-white">
    {unreadCount > 99 ? "99+" : unreadCount}</span>;
}
