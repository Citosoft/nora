import { AppWindow, Bot, Workflow, type LucideIcon } from "lucide-react";
import type { LibraryKind } from "@shared/types/org-server/library.types";
import { BotAvatar } from "@/components/BotAvatar";
import type { LibraryItemIconProps } from "@/types/library.types";

const ICONS: Readonly<Record<LibraryKind, LucideIcon>> = { bot: Bot, workflow: Workflow, app: AppWindow };

/** The list does not carry bots' avatars, so there a bot shows the plain icon, as in the desktop app. */
export function LibraryItemIcon({ kind, avatar = null }: LibraryItemIconProps) {
  const Icon = ICONS[kind];
  return <span className="item-icon">{avatar === null ? <Icon size={16} aria-hidden="true" /> : <BotAvatar avatar={avatar} />}</span>;
}
