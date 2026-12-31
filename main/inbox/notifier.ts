import { inboxCounts, inboxTarget, inboxTier, isSnoozed } from "@shared/inbox/projection";
import type { InboxItem, InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { ComputersNotifierDeps, InboxNotice, InboxNotifierDeps } from "@main/types/inbox/inbox.types";
import { trackArrivals, watchInboxArrivals } from "./arrivals";

/** How a needs-you item reads as a desktop notification. */
export function describeInboxNotice(item: InboxItem): InboxNotice {
  const target = inboxTarget(item);
  switch (item.kind) {
    case "request": return { target, who: item.notice.who, title: item.notice.title, body: item.notice.body };
    case "workflow": return { target, who: item.workflowName, title: `${item.workflowName} needs you`, body: item.stopReason ?? item.objective };
    case "connector": return { target, who: item.name, title: `${item.name} needs you to sign in`, body: "Sign in again so your agents can use its tools." };
    case "outcome": return { target, who: item.conversation.bot?.name ?? item.conversation.title, title: item.conversation.title, body: item.preview ?? "" };
    case "alert": return { target, who: item.appName, title: item.title, body: item.detail ?? item.appName };
    case "org-approval": return { target, who: item.orgName, title: item.title, body: item.message || `${item.workflowName} is waiting for your approval.` };
    case "org-thread": return {
      target,
      who: item.authorName ?? item.orgName,
      title: item.hasUnreadMention ? `${item.authorName ?? "A teammate"} mentioned you in ${item.title}` : item.title,
      body: item.preview ?? `${item.unreadCount} unread ${item.unreadCount === 1 ? "reply" : "replies"}`
    };
  }
}

/** Needs-you items that are not snoozed: what the badge counts and what is announced as it arrives. */
export const awakeNeedsYou = (snapshot: InboxSnapshot, now: string): InboxItem[] =>
  snapshot.items.filter((item) => inboxTier(item) === "needs-you" && !isSnoozed(item, now));

/** A workflow can ask for approval on phones only. */
const announcedOnDesktop = (item: InboxItem): boolean => item.kind !== "workflow" || !item.decision || item.decision.channels.includes("desktop");

/**
 * Keeps the badge equal to what needs the user and notifies once for each needs-you item as it arrives or wakes from a
 * snooze. Items already waiting when Nora starts are counted but not announced again.
 */
export function startInboxNotifier(deps: InboxNotifierDeps): () => void {
  deps.setBadge(inboxCounts(deps.inbox.snapshot().items, deps.now()).needsYou);
  return watchInboxArrivals({ inbox: deps.inbox, select: (snapshot) => awakeNeedsYou(snapshot, deps.now()) }, (snapshot, arrived) => {
    deps.setBadge(inboxCounts(snapshot.items, deps.now()).needsYou);
    if (!arrived.length || !deps.shouldNotify()) return;
    for (const item of arrived) if (announcedOnDesktop(item)) deps.notify(describeInboxNotice(item));
  });
}

/**
 * The same for the account's other computers, naming the one that needs the user. What was already waiting when a computer's
 * inbox was first read is not announced. One that is offline cannot be answered, so it is not counted.
 */
export function startComputersNotifier(deps: ComputersNotifierDeps): () => void {
  const trackers = new Map<string, ReturnType<typeof trackArrivals>>();
  const update = (): void => {
    const now = deps.now();
    const computers = deps.computers.snapshot();
    const listed = new Set(computers.map((computer) => computer.runtimeId));
    for (const runtimeId of [...trackers.keys()]) if (!listed.has(runtimeId)) trackers.delete(runtimeId);
    let waiting = 0;
    for (const { runtimeId, name, online, items } of computers) {
      const selected = awakeNeedsYou({ items }, now);
      if (online) waiting += selected.length;
      const track = trackers.get(runtimeId);
      if (!track) { trackers.set(runtimeId, trackArrivals(selected)); continue; }
      const arrived = track(selected).filter(announcedOnDesktop);
      if (!arrived.length || !deps.shouldNotify()) continue;
      for (const item of arrived) {
        const notice = describeInboxNotice(item);
        deps.notify({ ...notice, title: `${notice.title} on ${name}` }, runtimeId);
      }
    }
    deps.setBadge(waiting);
  };
  update();
  return deps.computers.subscribe(update);
}
