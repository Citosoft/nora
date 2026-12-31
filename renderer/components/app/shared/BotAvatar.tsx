import { memo, useMemo } from "react";
import type { CSSProperties } from "react";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import { botFaceStyle, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { BOT_RING, botFaceTransform } from "@shared/bots/avatar/body";
import { BOT_AVATAR_SURFACES } from "@shared/bots/avatar/palettes";
import { BotBody } from "./BotBody";
import { BotFaceEyes } from "./BotFaceEyes";
import type { BotAvatarState } from "@shared/types/bots/avatar.types";
import type { BotAvatarProps } from "@/components/app/types/botAvatar.types";

const STATE_LABELS: Readonly<Record<BotAvatarState, string>> = {
  idle: "idle", thinking: "thinking", working: "working", searching: "searching", speaking: "replying", waiting: "needs you", failed: "failed", settled: "settled"
};

/**
 * A bot's face as a soft 3D shape in the bot's colour, with glossy eyes that carry the state.
 * Motion lives in CSS (`.bot-avatar` in styles.css).
 */
export const BotAvatar = memo(function BotAvatar({ avatar, state = "idle", size, label, className }: BotAvatarProps) {
  const resolved = useMemo(() => resolveBotAvatar(avatar), [avatar]);
  const face = useMemo(() => botFaceStyle(resolved), [resolved]);
  const geometry = botShapeGeometry(resolved.shape);
  const style = {
    "--bot-avatar-blink": `${face.blinkDelaySeconds.toFixed(2)}s`,
    "--bot-avatar-phase": `${(-(face.blinkDelaySeconds * 1.6)).toFixed(2)}s`
  } as CSSProperties;
  return <svg viewBox="0 0 100 100" width={size} height={size} className={`bot-avatar ${className ?? ""}`} data-state={state} data-spin={geometry.spin ? "true" : undefined} style={style}
    role={label ? "img" : undefined} aria-label={label ? `${label}, ${STATE_LABELS[state]}` : undefined} aria-hidden={label ? undefined : true}
    focusable="false">
    <path className="bot-avatar-ring" d={geometry.path} fill="none" {...BOT_RING} />
    <BotBody geometry={geometry} palette={resolved.palette} />
    <g transform={botFaceTransform(geometry)}>
      <BotFaceEyes eyes={botFaceEyes(face, state)} ink={BOT_AVATAR_SURFACES[resolved.palette].ink} glint="white" />
    </g>
  </svg>;
});
