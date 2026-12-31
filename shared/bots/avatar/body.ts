import { BOT_AVATAR_SURFACES } from "@shared/bots/avatar/palettes";
import type { BotAvatarPalette } from "@shared/types/bots/bots.types";
import type { BotBodyPaint, BotGradientStop, BotShapeGeometry } from "@shared/types/bots/avatar.types";

/** Shapes are normalised to 68 units; the body fills 84 of the avatar's 100, and the "needs you" ring sits just outside it. */
const BODY_SCALE = 84 / 68;
const RING_SCALE = BODY_SCALE * 1.13;
const aboutCentre = (scale: number): string => `translate(50 51) scale(${scale}) translate(-50 -51)`;

export const BOT_BODY_TRANSFORM = aboutCentre(BODY_SCALE);
export const BOT_RING = { transform: aboutCentre(RING_SCALE), strokeWidth: 3 / RING_SCALE } as const;
/** A disc that covers any shape at any angle, for painting a lit body through a turning outline. */
export const BOT_BODY_COVER = { cx: 50, cy: 51, r: 50 } as const;

/** Places the 100-unit face box inside the shape. */
export function botFaceTransform({ faceScale, faceOffsetY }: Pick<BotShapeGeometry, "faceScale" | "faceOffsetY">): string {
  const inset = 50 * (1 - faceScale);
  return `translate(${inset} ${inset + faceOffsetY * BODY_SCALE}) scale(${faceScale})`;
}

const white = (offset: number, opacity: number): BotGradientStop => ({ offset, color: "#FFFFFF", opacity });
const solid = (offset: number, color: string): BotGradientStop => ({ offset, color, opacity: 1 });
/** Light bounces off the top left edge and, more faintly, the bottom right. The body clips the outer half of the stroke. */
const RIM = { x1: 0.2, y1: 0, x2: 0.8, y2: 1, strokeWidth: 6 / BODY_SCALE, stops: [white(0, 0.38), white(0.4, 0), white(0.72, 0), white(1, 0.24)] } as const;
const SHINE_STOPS = [white(0, 0.42), white(1, 0)] as const;

/** Lights a body from the top left. It is all gradients, with no blurs, so dozens of avatars can animate at once. */
export function botBodyPaint({ bounds }: Pick<BotShapeGeometry, "bounds">, palette: BotAvatarPalette): BotBodyPaint {
  const { lit, body, shade } = BOT_AVATAR_SURFACES[palette];
  const shine = { cx: 50 - 14 / BODY_SCALE, cy: bounds.y + 13 / BODY_SCALE };
  return {
    gradientTransform: `translate(${bounds.x} ${bounds.y}) scale(${bounds.width} ${bounds.height})`,
    fill: { cx: 0.32, cy: 0.18, r: 0.95, stops: [solid(0, lit), solid(0.45, body), solid(1, shade)] },
    rim: RIM,
    shine: { ...shine, rx: 21 / BODY_SCALE, ry: 11 / BODY_SCALE, transform: `rotate(-20 ${shine.cx} ${shine.cy})`, stops: SHINE_STOPS }
  };
}
