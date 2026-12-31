import { AppMark } from "@/components/app/shared/AppMark";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Button } from "@/components/ui/button";
import { botStartLabel } from "@/components/app/logic/botNavigation";
import type { BotListRailProps } from "@/components/app/types/botList.types";

/** The list while the sidebar is collapsed: faces only. */
export function BotListRail({ bots, mixed, onMessage }: BotListRailProps) {
  return <nav aria-label="Bots" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto py-1">
    {bots.map((bot) => {
      const { item: { name, avatar, state, unreadCount }, computer } = bot;
      const label = `${botStartLabel({ name })}${mixed ? ` on ${computer.name}` : ""}`;
      return <Button key={bot.key} type="button" variant="ghost" size="icon" className={`relative size-9 shrink-0 ${computer.online ? "" : "opacity-60"}`}
        aria-label={unreadCount > 0 ? `${label}, ${unreadCount} unread` : label} tooltip={mixed ? `${name} · ${computer.name}` : name} onClick={() => onMessage(bot)}>
        {avatar ? <BotAvatar avatar={avatar} state={state} size={28} /> : <AppMark className="size-6 shrink-0" />}
        {unreadCount > 0 && <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-semibold tabular-nums leading-none text-white">
          {unreadCount > 99 ? "99+" : unreadCount}</span>}
      </Button>;
    })}
  </nav>;
}
