import { isNoraChat } from "@shared/bots/noraChat";
import type { BotCard, BotDirectoryView } from "@/types/bot.types";

/** Nora stands apart at the top; while searching she is a result like any other. */
export function botDirectoryView(cards: readonly BotCard[], search: string): BotDirectoryView {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length) {
    return { assistant: null, rows: cards.filter(({ bot, preview }) => {
      const text = `${bot.name} ${bot.role} ${preview}`.toLowerCase();
      return words.every((word) => text.includes(word));
    }) };
  }
  return { assistant: cards.find(({ bot }) => isNoraChat(bot.id)) ?? null, rows: cards.filter(({ bot }) => !isNoraChat(bot.id)) };
}

export const isUnread = ({ bot }: BotCard, unread: ReadonlySet<string>): boolean => bot.chatConversationId !== null && unread.has(bot.chatConversationId);

/** The unread rows past the bottom edge of what is visible, as row indexes. `visibleBottom` is measured from the top of the first row. */
export function unreadBelow(rows: readonly BotCard[], unread: ReadonlySet<string>, rowHeight: number, visibleBottom: number): number[] {
  return rows.flatMap((card, index) => isUnread(card, unread) && index * rowHeight + rowHeight / 2 > visibleBottom ? [index] : []);
}
