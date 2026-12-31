import { NORA_BOT_ID } from "@shared/bots/catalog";
import { findChatBot } from "@shared/bots/noraChat";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { PlacedInboxItem } from "@/components/app/types/inbox.types";
import type { InboxItem, InboxOutcomeItem } from "@shared/types/inbox/inbox.types";
import type { AppToast, AppToastIcon } from "@/components/app/types/appToast.types";

/** Long enough to notice and open a bot's incoming DM without lingering indefinitely. */
export const BOT_DM_TOAST_DURATION_MS = 12_000;
const DM_TOAST_PREVIEW_MAX = 140;

function isUnreadDirectMessageOutcome(item: InboxItem): item is InboxOutcomeItem {
  return item.kind === "outcome"
    && !item.readAt
    && item.run.state === "completed"
    && Boolean(item.conversation.direct);
}

/** Collects the ids of unread direct-message outcomes currently in the inbox, to seed arrival tracking on startup. */
export function unreadDirectMessageOutcomeIds(items: readonly InboxItem[]): Set<string> {
  return new Set(items.filter(isUnreadDirectMessageOutcome).map((item) => item.id));
}

/** Unread bot messages on every device the Bots list can show; other devices' Noras are not in it. */
export function countUnreadBotMessages(items: readonly PlacedInboxItem[]): number {
  return items.filter(({ item, computer }) => isUnreadDirectMessageOutcome(item) && !(computer && item.conversation.direct?.botId === NORA_BOT_ID)).length;
}

/**
 * Finds unread completed bot DM outcomes that arrived since `seenIds` was last updated.
 * Every newly observed id is recorded in `nextSeen` (even when currently viewed) so navigating away later does not re-fire it.
 */
export function selectNewDirectMessageOutcomes(
  items: readonly InboxItem[],
  seenIds: ReadonlySet<string>,
  viewedConversationId: string | null
): { arrived: InboxOutcomeItem[]; nextSeen: Set<string> } {
  const unread = items.filter(isUnreadDirectMessageOutcome);
  const nextSeen = new Set(seenIds);
  const arrived: InboxOutcomeItem[] = [];
  for (const item of unread) {
    if (seenIds.has(item.id)) continue;
    nextSeen.add(item.id);
    if (item.conversation.id !== viewedConversationId) {
      arrived.push(item);
    }
  }
  return { arrived, nextSeen };
}

function formatDirectMessagePreview(preview: string | null): string {
  const flat = preview?.replace(/\s+/g, " ").trim() ?? "";
  if (!flat) return "Sent you a direct message";
  return flat.length <= DM_TOAST_PREVIEW_MAX ? flat : `${flat.slice(0, DM_TOAST_PREVIEW_MAX - 1).trimEnd()}…`;
}

function resolveDirectMessageSender(
  item: InboxOutcomeItem,
  boot: Pick<NativeBoot, "personalization" | "sharedBots">
): { name: string; icon: AppToastIcon } {
  const direct = item.conversation.direct;
  const bot = direct
    ? findChatBot(boot.personalization.bots, direct.workspaceId, boot.sharedBots, direct.botId)
    : null;
  const name = bot?.name ?? direct?.name ?? item.conversation.bot?.name ?? item.conversation.title;
  const isNora = direct?.botId === NORA_BOT_ID;
  const avatar = isNora ? null : (bot?.avatar ?? direct?.avatar ?? item.conversation.bot?.avatar ?? null);
  const icon: AppToastIcon = avatar
    ? { kind: "bot", avatar, label: name }
    : { kind: "app-mark", label: name };
  return { name, icon };
}

export function buildBotDirectMessageToast(
  item: InboxOutcomeItem,
  boot: Pick<NativeBoot, "personalization" | "sharedBots">,
  onOpen: () => void
): Omit<AppToast, "id"> {
  const { name, icon } = resolveDirectMessageSender(item, boot);
  return {
    title: name,
    description: formatDirectMessagePreview(item.preview),
    variant: "info",
    durationMs: BOT_DM_TOAST_DURATION_MS,
    placement: "bottom-right",
    density: "comfortable",
    icon,
    dismissLabel: "Dismiss",
    primaryAction: { label: "Open", icon: "none", onClick: onOpen }
  };
}
