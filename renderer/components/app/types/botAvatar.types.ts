import type { BotAvatarState, BotFaceEyes } from "@shared/types/bots/avatar.types";
import type { BotAvatar, BotAvatarEyes, BotAvatarPalette, BotAvatarShape } from "@shared/types/bots/bots.types";

export interface BotAvatarProps {
  avatar: BotAvatar;
  state?: BotAvatarState;
  size: number;
  /** Accessible name; omit when an adjacent label already names the bot. */
  label?: string;
  className?: string;
}
export interface BotFaceEyesProps { eyes: BotFaceEyes; }
export interface BotAvatarStackProps {
  members: readonly { botId: string; avatar: BotAvatar }[];
  size: number;
  /** Names the group for assistive technology, e.g. "Group: Ada, Rex and Moss". */
  label: string;
  className?: string;
}
/** One part of an avatar on its own, as shown beside picker options; "seed" stands for an unpinned part. */
export type BotAvatarPart =
  | { kind: "shape"; shape: BotAvatarShape }
  | { kind: "palette"; palette: BotAvatarPalette }
  | { kind: "eyes"; eyes: BotAvatarEyes }
  | { kind: "seed" };
export interface BotAvatarPartPreviewProps { part: BotAvatarPart; size: number; }
/** A chat speaker's face: Nora shows the app's mark; every other bot its own avatar. */
export interface SpeakerAvatarProps extends BotAvatarProps { botId: string; }
