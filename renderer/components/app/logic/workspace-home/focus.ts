import { inboxTarget, inboxTier, isSnoozed } from "@shared/inbox/projection";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import { presentInboxEntry } from "../inbox/presentation";
import type { HomeFocusInput, ReviewItem } from "@/components/app/types/workspace-home/focus.types";

const hour = 3600000;

function fromInbox(item: InboxItem, review: boolean): ReviewItem | null {
  if (inboxTier(item) !== "needs-you" && (!review || item.readAt)) return null;
  const base = {
    id: item.id,
    at: item.occurredAt,
    priority: 0,
    ...(item.workspaceId && { workspaceId: item.workspaceId }),
    target: { kind: "inbox", entry: inboxTarget(item) }
  } as const;
  switch (item.kind) {
    case "request": return { ...base, category: "request", title: item.conversation.title, reason: item.request.title || item.notice.title, source: "Waiting for you" };
    case "org-approval": return { ...base, category: "approval", title: item.title, reason: item.message, source: "Approval requested" };
    case "org-thread": return {
      ...base,
      category: "request",
      title: item.title,
      reason: item.preview ?? `${item.unreadCount} unread ${item.unreadCount === 1 ? "reply" : "replies"}`,
      source: item.hasUnreadMention ? `${item.authorName ?? "Teammate"} mentioned you` : item.orgName
    };
    case "workflow": return { ...base, category: "workflow", title: item.workflowName, reason: item.decision?.title ?? item.stopReason ?? item.objective, source: item.status === "paused" ? "Paused workflow" : "Completed workflow" };
    case "alert": case "connector": {
      const entry = presentInboxEntry(item);
      return { ...base, category: item.kind === "alert" ? "alert" : "connection", title: entry.title, reason: entry.detail ?? entry.actionLabel, source: item.kind === "alert" ? item.appName : "Connection", priority: 1 };
    }
    case "outcome": return null;
  }
}

const byUrgency = (review: boolean) => (a: ReviewItem, b: ReviewItem): number =>
  a.priority - b.priority || (review ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)) || a.id.localeCompare(b.id);

export function buildFocusList({ rows, names, now }: Pick<HomeFocusInput, "rows" | "names" | "now">, inbox: readonly InboxItem[], review = false): ReviewItem[] {
  const items: ReviewItem[] = [];
  const previews = new Map<string, string>();
  const covered = new Set<string>();
  const instant = new Date(now).toISOString();
  for (const item of inbox) {
    if (item.kind === "request" || (item.kind === "outcome" && isSnoozed(item, instant))) covered.add(item.conversation.id);
    if (isSnoozed(item, instant)) continue;
    if (review && item.kind === "outcome" && item.preview) previews.set(item.conversation.id, item.preview);
    const suggestion = fromInbox(item, review);
    if (suggestion) items.push(suggestion);
  }
  for (const row of rows) {
    if (row.settled || covered.has(row.id) || (row.waitingOn && covered.has(row.waitingOn.conversationId))) continue;
    const age = now - Date.parse(row.updatedAt);
    let reason: string;
    let priority = 2;
    if (row.attention || row.waitingOn) {
      reason = row.waitingOn ? "A delegated thread needs your answer" : row.status;
      priority = 0;
    } else if (row.active || row.working) continue;
    else if (review && (row.target.kind === "thread" || row.hasDraft)) reason = row.status;
    else if (row.hasDraft && age >= hour) reason = "You started a message but haven’t sent it.";
    else if (row.status === "Interrupted" && age < 7 * 24 * hour) reason = "Work stopped before completion. Check where it left off.";
    else if (row.unread && age >= 24 * hour) reason = "You have an update you haven’t reviewed yet.";
    else continue;
    if (review) reason = [reason, row.hasDraft && "Unsent draft", row.unread && "Unread", previews.get(row.id)].filter(Boolean).join(" · ");
    items.push({ category: "thread", id: `thread:${row.id}:${row.updatedAt}`, title: row.title, reason, at: row.updatedAt, priority,
      workspaceId: row.workspaceId, source: names.get(row.workspaceId) ?? "Thread", target: { kind: "row", row } });
  }
  return items.sort(byUrgency(review));
}

/** This computer's list together with those of the account's other computers. */
export function buildHomeFocusList({ rows, names, now, elsewhere }: Omit<HomeFocusInput, "agenda">, inbox: readonly InboxItem[], review = false): ReviewItem[] {
  const here = buildFocusList({ rows, names, now }, inbox, review);
  if (!elsewhere.length) return here;
  const remote = elsewhere.flatMap(({ computer, ...input }) => buildFocusList({ ...input, now }, input.inbox, review)
    .map(({ workspaceId: _workspaceId, ...item }): ReviewItem => ({ ...item, id: `${computer.runtimeId}/${item.id}`, computer })));
  return [...here, ...remote].sort(byUrgency(review));
}
