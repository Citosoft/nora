import { inboxTarget, inboxTier, isSnoozed, trimPreview } from "@shared/inbox/projection";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import type { NeedsYouCard, NeedsYouModel } from "@/components/app/types/work-home/workHome.types";

/** Home keeps the list short; the Inbox holds the rest. */
export const NEEDS_YOU_LIMIT = 5;

function cardFromInboxItem(item: InboxItem): NeedsYouCard | null {
  const open = () => ({ kind: "inbox", target: inboxTarget(item) }) as const;
  switch (item.kind) {
    case "workflow":
      return { id: item.id, title: `${item.workflowName} is waiting for you`, detail: item.decision?.title ?? trimPreview(item.objective), source: "workflow", waitingSince: item.occurredAt, open: open() };
    case "connector":
      return { id: item.id, title: `Sign in to ${item.name}`, detail: "Nora needs access to carry on.", source: "connector", waitingSince: item.occurredAt, open: open() };
    case "alert":
      return { id: item.id, title: item.title, detail: item.detail, source: "alert", waitingSince: item.occurredAt, open: open() };
    case "org-thread":
      return {
        id: item.id,
        title: item.hasUnreadMention ? `${item.authorName ?? "A teammate"} mentioned you in ${item.title}` : item.title,
        detail: item.preview ?? `${item.unreadCount} unread ${item.unreadCount === 1 ? "reply" : "replies"}`,
        source: "thread",
        waitingSince: item.occurredAt,
        open: open()
      };
    // Waiting questions are answered inline from their thread's request, and approvals have their own row.
    case "request": case "outcome": case "org-approval":
      return null;
  }
}

function cardFromThread(row: ThreadNavigationRow): NeedsYouCard {
  return { id: `thread:${row.id}`, title: row.title, detail: row.waitingOn ? `${row.waitingOn.name} is waiting for your answer` : "Needs a look", source: "thread", waitingSince: row.updatedAt, open: { kind: "thread", row } };
}

/**
 * What waits on the user, oldest first, capped. `items` are the inbox items for this workspace (or none in particular);
 * `threads` are the workspace's threads that need attention and are not already answerable inline.
 */
export function buildNeedsYou(items: readonly InboxItem[], threads: readonly ThreadNavigationRow[], now: string): NeedsYouModel {
  const awake = items.filter((item) => inboxTier(item) === "needs-you" && !isSnoozed(item, now));
  const approvals = awake.filter((item): item is Extract<InboxItem, { kind: "org-approval" }> => item.kind === "org-approval")
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const cards = [...awake.flatMap((item) => cardFromInboxItem(item) ?? []), ...threads.map(cardFromThread)]
    .sort((a, b) => a.waitingSince.localeCompare(b.waitingSince) || a.id.localeCompare(b.id));
  const room = Math.max(0, NEEDS_YOU_LIMIT - approvals.length);
  return { approvals: approvals.slice(0, NEEDS_YOU_LIMIT), cards: cards.slice(0, room), hidden: Math.max(0, approvals.length - NEEDS_YOU_LIMIT) + Math.max(0, cards.length - room) };
}

/** Inbox items shown on a workspace's Home: that workspace's, plus those tied to none (connectors, organisation approvals). */
export function inboxItemsForWorkspace(items: readonly InboxItem[], workspaceId: string | null): InboxItem[] {
  return items.filter((item) => !item.workspaceId || item.workspaceId === workspaceId);
}
