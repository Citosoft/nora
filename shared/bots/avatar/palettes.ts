import type { BotAvatarPalette } from "@shared/types/bots/bots.types";
import type { BotAvatarPaletteColors, BotAvatarSurface } from "@shared/types/bots/avatar.types";

/** Even-weight flat accents, for washes and chat bubbles in the bot's colour. */
export const BOT_AVATAR_PALETTE_COLORS: Readonly<Record<BotAvatarPalette, BotAvatarPaletteColors>> = {
  green: { light: "#3DB88C", deep: "#1C7A58" },
  blue: { light: "#5A86F2", deep: "#2B50C2" },
  violet: { light: "#9479F2", deep: "#5F41C6" },
  coral: { light: "#F2876A", deep: "#C24F35" },
  amber: { light: "#EDB24C", deep: "#B87713" },
  pink: { light: "#EA74A4", deep: "#B33F6C" },
  teal: { light: "#38B2C6", deep: "#16768A" },
  slate: { light: "#7D8CA3", deep: "#46546A" },
  lime: { light: "#8DC25A", deep: "#4F8624" },
  indigo: { light: "#6A6EE8", deep: "#3638B0" }
};

/**
 * The same colours as lit surfaces, shared with the withnora.run avatars. Each shifts hue as it darkens,
 * as a real surface does under warm light, and `ink` is dark enough for the eyes to read on the body.
 */
export const BOT_AVATAR_SURFACES: Readonly<Record<BotAvatarPalette, BotAvatarSurface>> = {
  green: { lit: "#9BEBC0", body: "#3DB88C", shade: "#17806F", ink: "#0B2A24" },
  blue: { lit: "#9CCBFF", body: "#5A86F2", shade: "#3B4FD0", ink: "#0E1640" },
  violet: { lit: "#D3B8FF", body: "#9479F2", shade: "#6A45D0", ink: "#1E1245" },
  coral: { lit: "#FFCBA3", body: "#F2876A", shade: "#D44E5A", ink: "#3F1216" },
  amber: { lit: "#FFE39A", body: "#EDB24C", shade: "#D07F2A", ink: "#3B220A" },
  pink: { lit: "#FFC2CF", body: "#EA74A4", shade: "#B9468F", ink: "#3A102A" },
  teal: { lit: "#95EBE3", body: "#38B2C6", shade: "#1C7BA6", ink: "#082837" },
  slate: { lit: "#C6D0DE", body: "#8795AB", shade: "#56647E", ink: "#141A26" },
  lime: { lit: "#D6F093", body: "#8DC25A", shade: "#4B9140", ink: "#142B11" },
  indigo: { lit: "#B4B8FF", body: "#7478EC", shade: "#4A46C6", ink: "#111038" }
};
