import { compareInboxItems, inboxCounts, inboxTier, isSnoozed } from "@shared/inbox/projection";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import { itemComputer } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import type { InboxListFilter, InboxSection, InboxSnoozeChoice, InboxView, InboxViewCount, PlacedInboxItem } from "@/components/app/types/inbox.types";

export const INBOX_VIEW_LABELS: Readonly<Record<InboxView, string>> = Object.freeze({ all: "Inbox", "needs-you": "Needs you", updates: "Updates", snoozed: "Snoozed" });

/** This computer's inbox together with the last known ones of the account's other computers. */
export function placeInboxItems(own: readonly InboxItem[], hosts: readonly RemoteHost[]): PlacedInboxItem[] {
  const here = own.map((item): PlacedInboxItem => ({ key: item.id, item, computer: null }));
  const elsewhere = hosts.flatMap((host) => {
    const computer = itemComputer(host);
    return host.inboxItems.map((item): PlacedInboxItem => ({ key: `${computer.runtimeId}/${item.id}`, item, computer }));
  });
  return elsewhere.length ? [...here, ...elsewhere].sort((a, b) => compareInboxItems(a.item, b.item) || a.key.localeCompare(b.key)) : here;
}

/** Items that can be dealt with now, which is what counts and badges show; an offline computer's cannot. */
export function reachableInboxItems(items: readonly PlacedInboxItem[]): InboxItem[] {
  return items.flatMap(({ item, computer }) => computer && !computer.online ? [] : [item]);
}

/** Words matched against an item's title and detail, so search finds a bot, a thread, a workflow or a connector by name. */
export function inboxItemText(item: InboxItem): string {
  switch (item.kind) {
    case "request": return `${item.notice.title} ${item.notice.body} ${item.conversation.title}`;
    case "outcome": return `${item.conversation.bot?.name ?? ""} ${item.conversation.title} ${item.preview ?? ""}`;
    case "workflow": return `${item.workflowName} ${item.objective} ${item.stopReason ?? ""}`;
    case "connector": return item.name;
    case "alert": return `${item.appName} ${item.title} ${item.detail ?? ""}`;
    case "org-approval": {
      const attachmentWords = item.attachments.map((entry) => entry.kind === "document" ? `${entry.title} ${entry.path ?? ""}` : entry.label).join(" ");
      return `${item.orgName} ${item.title} ${item.workflowName} ${item.requestedBy} ${item.message} ${attachmentWords}`;
    }
    case "org-thread": return `${item.orgName} ${item.title} ${item.authorName ?? ""} ${item.preview ?? ""}`;
  }
}

/** A workspace is on this computer; the same project elsewhere has the same ID but is a different workspace. */
const inWorkspace = ({ item, computer }: PlacedInboxItem, workspaceId: string | null): boolean =>
  !workspaceId || (!computer && (!item.workspaceId || item.workspaceId === workspaceId));

function matches(placed: PlacedInboxItem, filter: InboxListFilter): boolean {
  if (!inWorkspace(placed, filter.workspaceId)) return false;
  const query = filter.query.trim().toLowerCase();
  return !query || `${inboxItemText(placed.item)} ${placed.computer?.name ?? ""}`.toLowerCase().includes(query);
}

/** The sections a view shows, in order; snoozed items only appear in the Snoozed view. */
export function buildInboxSections(items: readonly PlacedInboxItem[], filter: InboxListFilter, now: string): InboxSection[] {
  const visible = items.filter((item) => matches(item, filter));
  const awake = visible.filter(({ item }) => !isSnoozed(item, now));
  const sections: InboxSection[] = [
    { id: "needs-you", title: "Needs you", items: awake.filter(({ item }) => inboxTier(item) === "needs-you") },
    { id: "updates", title: "Updates", items: awake.filter(({ item }) => inboxTier(item) === "update") },
    { id: "snoozed", title: "Snoozed", items: visible.filter(({ item }) => isSnoozed(item, now)) }
  ];
  const shown: Record<InboxView, readonly InboxSection["id"][]> = { all: ["needs-you", "updates"], "needs-you": ["needs-you"], updates: ["updates"], snoozed: ["snoozed"] };
  return sections.filter((section) => shown[filter.view].includes(section.id));
}

export function inboxViewCounts(items: readonly PlacedInboxItem[], workspaceId: string | null, now: string): InboxViewCount[] {
  const scoped = reachableInboxItems(items.filter((placed) => inWorkspace(placed, workspaceId)));
  const counts = inboxCounts(scoped, now);
  return [
    { view: "all", label: INBOX_VIEW_LABELS.all, count: counts.needsYou + counts.unread },
    { view: "needs-you", label: INBOX_VIEW_LABELS["needs-you"], count: counts.needsYou },
    { view: "updates", label: INBOX_VIEW_LABELS.updates, count: counts.unread },
    { view: "snoozed", label: INBOX_VIEW_LABELS.snoozed, count: scoped.filter((item) => isSnoozed(item, now)).length }
  ];
}

/** Unread updates in what a view shows, by the computer they are on, for "Mark all read". */
export function unreadUpdateIds(sections: readonly InboxSection[]): Map<string | null, string[]> {
  const unread = new Map<string | null, string[]>();
  for (const { item, computer } of sections.flatMap((section) => section.items)) {
    if (inboxTier(item) !== "update" || item.readAt || (computer && !computer.online)) continue;
    const runtimeId = computer?.runtimeId ?? null;
    unread.set(runtimeId, [...unread.get(runtimeId) ?? [], item.id]);
  }
  return unread;
}

/** Later today (in three hours), this evening at 6pm when that is still ahead, tomorrow and next week at 9am. */
export function snoozeChoices(now: Date): InboxSnoozeChoice[] {
  const at = (days: number, hour: number): Date => { const next = new Date(now); next.setDate(next.getDate() + days); next.setHours(hour, 0, 0, 0); return next; };
  const evening = at(0, 18);
  const daysToMonday = ((8 - now.getDay()) % 7) || 7;
  return [
    { label: "In 3 hours", until: new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString() },
    ...(evening.getTime() - now.getTime() > 60 * 60 * 1000 ? [{ label: "This evening", until: evening.toISOString() }] : []),
    { label: "Tomorrow", until: at(1, 9).toISOString() },
    { label: "Next week", until: at(daysToMonday, 9).toISOString() }
  ];
}
