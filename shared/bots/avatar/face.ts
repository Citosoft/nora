import type { BotAvatarState, BotFaceEyes, BotFaceStyle, BotOpenEye } from "@shared/types/bots/avatar.types";

/**
 * Eye geometry in the 100-unit face box. Active states share the open eyes (CSS animates them per
 * state); failed and settled swap them for flat and closed lines.
 */
export function botFaceEyes(style: Pick<BotFaceStyle, "eyes" | "gap">, state: BotAvatarState): BotFaceEyes {
  const [left, right] = [50 - style.gap, 50 + style.gap];
  if (state === "settled") return { kind: "line", paths: [`M${left - 6} 50 q6 5 12 0`, `M${right - 6} 50 q6 5 12 0`] };
  if (state === "failed") return { kind: "line", paths: [`M${left - 5} 55 h10`, `M${right - 5} 55 h10`] };
  return { kind: "open", eyes: [openEye(style.eyes, left), openEye(style.eyes, right)] };
}

function openEye(eyes: BotFaceStyle["eyes"], x: number): BotOpenEye {
  switch (eyes) {
    case "oval": return { shape: { kind: "rect", x: x - 5, y: 39, width: 10, height: 20, rx: 5 }, glint: { cx: x - 1.2, cy: 44, r: 2.2 } };
    case "dot": return { shape: { kind: "circle", cx: x, cy: 49, r: 6.8 }, glint: { cx: x - 2, cy: 46.8, r: 2.2 } };
    case "pupil": return { shape: { kind: "rect", x: x - 7, y: 43.5, width: 14, height: 11, rx: 5.5 }, glint: { cx: x - 3, cy: 47.4, r: 1.8 } };
  }
}
