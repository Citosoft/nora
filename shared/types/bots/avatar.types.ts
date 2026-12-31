import type { BotAvatar } from "./bots.types";

/** Activity an avatar's body and eyes express; maps from thread or run state. */
export type BotAvatarState = "idle" | "thinking" | "working" | "searching" | "speaking" | "waiting" | "failed" | "settled";
export type BotAvatarPoint = readonly [number, number];
export interface BotShapeSpec {
  points(): BotAvatarPoint[];
  /** Moves and scales the face so it sits inside shapes whose visual centre is off-centre. */
  faceOffsetY?: number;
  faceScale?: number;
  /** True for radially symmetric outlines that read cleanly when rotating a full turn. */
  spin?: boolean;
}
export interface BotShapeBounds { x: number; y: number; width: number; height: number; }
export interface BotShapeGeometry { path: string; bounds: BotShapeBounds; faceOffsetY: number; faceScale: number; spin: boolean; }
/** Seed-driven face traits: which eyes, how far apart, and when the idle blink falls. */
export interface BotFaceStyle { eyes: NonNullable<BotAvatar["eyes"]>; gap: number; blinkDelaySeconds: number; }
export type BotFaceEyeShape =
  | { kind: "rect"; x: number; y: number; width: number; height: number; rx: number }
  | { kind: "circle"; cx: number; cy: number; r: number };
/** The small reflection that makes an open eye look glossy. */
export interface BotEyeGlint { cx: number; cy: number; r: number; }
export interface BotOpenEye { shape: BotFaceEyeShape; glint: BotEyeGlint; }
/** Filled eyes while the bot is active, or a pair of stroked lines once it has failed or settled. */
export type BotFaceEyes =
  | { kind: "open"; eyes: readonly [BotOpenEye, BotOpenEye] }
  | { kind: "line"; paths: readonly [string, string] };
/** The bot's colour as a flat accent: `deep` reads on light surfaces, `light` on dark ones. */
export interface BotAvatarPaletteColors { light: string; deep: string; }
/** The bot's colour as a lit surface: where the light lands, the body, its shaded side, and the eyes. */
export interface BotAvatarSurface { lit: string; body: string; shade: string; ink: string; }
export interface BotGradientStop { offset: number; color: string; opacity: number; }
/**
 * How a body is lit, in the shape's own units. `fill` and `rim` gradients are given as fractions of the
 * shape's bounds, which `gradientTransform` maps to user space.
 */
export interface BotBodyPaint {
  gradientTransform: string;
  fill: { cx: number; cy: number; r: number; stops: readonly BotGradientStop[] };
  rim: { x1: number; y1: number; x2: number; y2: number; strokeWidth: number; stops: readonly BotGradientStop[] };
  shine: { cx: number; cy: number; rx: number; ry: number; transform: string; stops: readonly BotGradientStop[] };
}
