import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import type { HomeBot } from "@/components/app/types/work-home/workHome.types";

/** A bot's configured avatar; Nora has none and keeps the app mark. */
export function HomeBotAvatar({ bot, size = 22 }: { bot: Pick<HomeBot, "name" | "avatar">; size?: number }) {
  return bot.avatar ? <BotAvatar avatar={bot.avatar} size={size} label={bot.name} /> : <NoraGlyph className="size-5" />;
}
