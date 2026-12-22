import type { ReactNode } from "react";
import type { BotAvatarState } from "@shared/types/bots/avatar.types";
import type { BotAvatar } from "@shared/types/bots/bots.types";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { ExecutionState } from "./conversationState.types";

export interface BotAvatarProps {
  avatar: BotAvatar;
  name: string;
  size?: number;
  /** What the bot is doing: working bots move, waiting ones get a ring. */
  state?: BotAvatarState;
  /** A filled body with cut-out eyes, which stands out more on a plain page than the outline. */
  solid?: boolean;
}

/** Nora apart from the bots, or null while searching and on computers that don't offer her. */
export interface BotDirectoryView { assistant: BotCard | null; rows: BotCard[]; }

export interface BotDirectoryBarProps {
  search: string;
  onSearch: (search: string) => void;
  /** Unread chats past the end of what is on screen. */
  unreadBelow: number;
  onShowUnread: () => void;
  /** Null where the sidebar already leads there. */
  onOpenDashboard: (() => void) | null;
}

/** One pixel of the Nora mark, in a 100-unit square. */
export interface NoraMarkCell { x: number; y: number; width: number; height: number; opacity: number; }

export interface SpeakerAvatarProps extends BotAvatarProps {
  botId: string;
}

/** The colours of the user's own bubbles in a bot's chat. */
export interface BubbleColors {
  background: string;
  text: string;
}

/** Names one bot on a computer in an address. */
export interface BotRouteProps {
  runtimeId: string;
  botId: string;
  /** Set for a workspace bot, which has one chat per workspace; null for a global bot. */
  workspaceId: string | null;
}

/** A bot with what is going on in its chat, ready to show as a card, a row or a face. */
export interface BotCard {
  /** Unique on a computer: a global and a workspace bot can share an id. */
  key: string;
  bot: RemoteBot;
  status: ExecutionState | null;
  face: BotAvatarState;
  /** One line: what it needs or is doing, else the last message, else its role. */
  preview: string;
  /** When something last happened in its chat; null before the first message. */
  at: string | null;
}

export interface BotListProps {
  cards: readonly BotCard[];
  onOpen: (bot: RemoteBot) => void;
}

export interface BotGridProps extends BotListProps {
  /** Adds a "New bot" tile at the end. */
  onCreate?: (() => void) | undefined;
}

export interface BotStripProps extends BotGridProps {
  activeConversationId?: string | null;
  /** Mouse users can't swipe the strip, so permanent columns show its scroll bar. */
  scrollBar?: boolean;
  /** The colour behind the strip, which status dots are cut out of. */
  background: string;
}

export interface BotTileProps {
  name: string;
  accessibilityLabel: string;
  selected?: boolean;
  onPress: () => void;
  children: ReactNode;
}

export interface BotAvatarPickerProps {
  avatar: BotAvatar;
  name: string;
  onChange: (avatar: BotAvatar) => void;
}
