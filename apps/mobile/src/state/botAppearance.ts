import { BOT_AVATAR_PALETTE_COLORS } from "@shared/bots/avatar/palettes";
import { isNoraChat } from "@shared/bots/noraChat";
import { resolveBotAvatar } from "@shared/bots/avatar/resolve";
import type { BotAvatar, BotAvatarPalette } from "@shared/types/bots/bots.types";
import type { BubbleColors } from "@/types/bot.types";
import type { ColorScheme } from "@/types/theme.types";

/** The bot's line colour: deeper on light screens and brighter on dark ones, as on the desktop. */
export const paletteColor = (palette: BotAvatarPalette, scheme: ColorScheme): string => BOT_AVATAR_PALETTE_COLORS[palette][scheme === "dark" ? "light" : "deep"];

/** The colour as a wash for the bot's card and chat, faint enough to keep text readable. */
export function botTint(avatar: BotAvatar, scheme: ColorScheme): string {
  return `${paletteColor(resolveBotAvatar(avatar).palette, scheme)}${scheme === "dark" ? "26" : "14"}`;
}

/** The wash behind whoever you are chatting with; Nora wears the app's mark, so hers is the app's own ink rather than a bot colour. */
export function speakerTint(botId: string, avatar: BotAvatar, scheme: ColorScheme): string {
  if (!isNoraChat(botId)) return botTint(avatar, scheme);
  return scheme === "dark" ? "#FFFFFF1F" : "#0D0D0D0F";
}

/** Relative luminance of a #RRGGBB colour (WCAG). */
function luminance(hex: string): number {
  const channel = (start: number): number => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Your own bubbles in a bot's chat: solid in its colour, with whichever of black or white reads better on it. */
export function botBubble(avatar: BotAvatar, scheme: ColorScheme): BubbleColors {
  const background = paletteColor(resolveBotAvatar(avatar).palette, scheme);
  const light = luminance(background);
  return { background, text: 1.05 / (light + 0.05) >= (light + 0.05) / 0.05 ? "#FFFFFF" : "#000000" };
}

/** Your own bubbles in any direct chat, Nora's included. */
export function speakerBubble(botId: string, avatar: BotAvatar, scheme: ColorScheme): BubbleColors {
  if (!isNoraChat(botId)) return botBubble(avatar, scheme);
  return scheme === "dark" ? { background: "#FFFFFF", text: "#0D0D0D" } : { background: "#0D0D0D", text: "#FFFFFF" };
}
