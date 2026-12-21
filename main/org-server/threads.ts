import { stripSharedThreadDiscussionPrompt } from "@shared/org-server/threads";
import { activeOrgFromView } from "./activeOrg";
import type { ActiveOrgRef } from "@main/types/org-server/activeOrg.types";
import type { OrgThreadsCoordinator, OrgThreadsCoordinatorOptions } from "@main/types/org-server/threads.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import type { InboxOrgThreadSource } from "@shared/types/inbox/inbox.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { SharedThreadLink, SharedThreadMessageInputParsed } from "@shared/types/org-server/threads.types";

const MAX_MIRRORED_BODY = 31_500;

function sanitizeClientMsgId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._:-]/g, "_").slice(0, 128);
  return cleaned.length >= 4 ? cleaned : `msg_${cleaned.padEnd(4, "0")}`;
}

function buildMirroredMessage(
  item: Extract<TimelineItem, { kind: "message" }>,
  bot: { name: string; avatar: NonNullable<SharedThreadMessageInputParsed["botAvatar"]> } | null,
  ownerName: string
): SharedThreadMessageInputParsed | null {
  if (!item.complete) return null;
  const rawBody = (item.chatText ?? item.text).trim();
  if (!rawBody) return null;
  const body = rawBody.length > MAX_MIRRORED_BODY ? `${rawBody.slice(0, MAX_MIRRORED_BODY - 1)}…` : rawBody;
  const clientMsgId = sanitizeClientMsgId(`local:${item.id}`);
  if (item.role === "assistant") {
    return {
      clientMsgId,
      authorKind: "assistant",
      authorName: bot?.name ?? "Nora",
      botAvatar: bot?.avatar ?? null,
      body,
      mentions: []
    };
  }
  if (item.role === "user") {
    const mirrored = stripSharedThreadDiscussionPrompt(body);
    if (!mirrored) return null;
    return {
      clientMsgId,
      authorKind: "user",
      authorName: ownerName.trim() || "Owner",
      body: mirrored,
      mentions: []
    };
  }
  return null;
}

/**
 * Tracks shared organisation threads for the active org:
 * - Feeds unread shared threads (and direct @mentions) into the desktop Inbox and notification pipeline.
 * - Persists local-conversation <-> shared-thread links so the owner's thread stays synced across restarts.
 * - Mirrors completed turns of linked local conversations in the background even when the thread is not open.
 */
export function createOrgThreadsCoordinator(options: OrgThreadsCoordinatorOptions): OrgThreadsCoordinator {
  let currentOrg: ActiveOrgRef | null = null;
  let inboxItems: InboxOrgThreadSource[] = [];
  let inboxSignature = "";
  let refreshGeneration = 0;
  let disposed = false;
  const linksByConversation = new Map<string, SharedThreadLink>();
  const mirroredClientIds = new Map<string, Set<string>>();

  const loadLinksCache = (): void => {
    void options.linksStore.list().then((links) => {
      if (disposed) return;
      linksByConversation.clear();
      for (const link of links) linksByConversation.set(link.conversationId, link);
    }).catch(() => undefined);
  };
  loadLinksCache();

  const mirrorCompletedItem = (conversationId: string, item: Extract<TimelineItem, { kind: "message" }>): void => {
    if (disposed) return;
    const link = linksByConversation.get(conversationId);
    const service = options.organizations();
    if (!link || !service) return;
    const header = options.host?.header(conversationId) ?? null;
    const bot = header?.conversation.bot ?? null;
    const msg = buildMirroredMessage(item, bot, options.ownerName?.() ?? "Owner");
    if (!msg) return;

    let seen = mirroredClientIds.get(conversationId);
    if (!seen) {
      seen = new Set<string>();
      mirroredClientIds.set(conversationId, seen);
    }
    if (seen.has(msg.clientMsgId)) return;
    seen.add(msg.clientMsgId);

    void service.run(link.server, {
      kind: "post-thread-messages",
      orgId: link.orgId,
      threadId: link.threadId,
      input: { messages: [msg] }
    }).then((outcome) => {
      if (!outcome.ok) {
        if (outcome.code === "not-found") {
          linksByConversation.delete(conversationId);
          mirroredClientIds.delete(conversationId);
          void options.linksStore.remove(conversationId).catch(() => undefined);
        } else {
          seen.delete(msg.clientMsgId);
        }
      }
    }).catch(() => {
      seen.delete(msg.clientMsgId);
    });
  };

  const unsubscribeHost = options.host
    ? options.host.subscribe({
        after: options.host.eventCursor(),
        onError: () => undefined,
        onEvent: (event) => {
          if (event.payload.kind === "item" && event.payload.item.kind === "message" && event.payload.item.complete) {
            mirrorCompletedItem(event.conversationId, event.payload.item);
          }
        }
      })
    : null;

  const setInboxItems = (next: InboxOrgThreadSource[]): void => {
    const signature = JSON.stringify(next);
    if (signature === inboxSignature) return;
    inboxSignature = signature;
    inboxItems = next;
    options.onInboxChanged();
  };

  const refresh = (): void => {
    if (disposed) return;
    const service = options.organizations();
    const target = currentOrg ?? activeOrgFromView(service?.view() ?? null);
    currentOrg = target;
    const generation = ++refreshGeneration;
    if (!service || !target) {
      setInboxItems([]);
      return;
    }
    void service.run(target.server, { kind: "list-threads", orgId: target.orgId }).then((outcome) => {
      if (disposed || generation !== refreshGeneration || !outcome.ok) return;
      const list = "threads" in outcome.value ? outcome.value.threads : [];
      const next: InboxOrgThreadSource[] = list
        .filter((thread) => thread.unreadCount > 0)
        .map((thread) => ({
          server: target.server,
          orgId: target.orgId,
          orgName: target.orgName,
          threadId: thread.id,
          title: thread.title,
          authorName: thread.latestMessageAuthorName,
          preview: thread.latestMessagePreview,
          unreadCount: thread.unreadCount,
          hasUnreadMention: thread.hasUnreadMention,
          updatedAt: thread.updatedAt
        }));
      setInboxItems(next);
    }).catch(() => undefined);
  };

  return {
    inboxThreads: () => inboxItems,
    listLinks: () => options.linksStore.list(),
    async saveLink(link: SharedThreadLink): Promise<SharedThreadLink> {
      const saved = await options.linksStore.save(link);
      linksByConversation.set(saved.conversationId, saved);
      return saved;
    },
    async deleteLink(conversationId: string): Promise<void> {
      linksByConversation.delete(conversationId);
      mirroredClientIds.delete(conversationId);
      await options.linksStore.remove(conversationId);
    },
    onOrganizationsChanged(view: OrganizationView) {
      currentOrg = activeOrgFromView(view);
      refresh();
    },
    onOrganizationEvent(event: OrganizationEvent) {
      if (event.event.type === "thread-updated" || event.event.type === "removed") {
        refresh();
      }
    },
    refresh,
    dispose() {
      disposed = true;
      unsubscribeHost?.();
    }
  };
}
