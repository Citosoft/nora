import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { organizationClient } from "@/components/app/clients/organizationClient";
import { useOptionalOrganizationPorts } from "@/components/app/hooks/useOrganizationPorts";
import { extractLocalTranscriptMessages, unfedDiscussionMessages } from "@/components/app/logic/organizations/sharedThreadSync";
import type { LocalSharedThreadBotInfo, LocalSharedThreadState } from "@/components/app/types/sharedThreads.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { SharedThreadLink, SharedThreadMessage, SharedThreadSummary } from "@shared/types/org-server/threads.types";

interface UseLocalSharedThreadInput {
  readonly conversationId: string | null;
  readonly title: string;
  readonly bot: LocalSharedThreadBotInfo | null;
  readonly ownerName: string;
  readonly items: readonly TimelineItem[];
}

export function useLocalSharedThread({
  conversationId,
  title,
  bot,
  ownerName,
  items
}: UseLocalSharedThreadInput): LocalSharedThreadState {
  const orgPorts = useOptionalOrganizationPorts();
  const activeOrg = orgPorts?.selected ?? orgPorts?.orgs[0] ?? null;
  const run = orgPorts?.run;

  const [link, setLink] = useState<SharedThreadLink | null>(null);
  const [thread, setThread] = useState<SharedThreadSummary | null>(null);
  const [messages, setMessages] = useState<SharedThreadMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const syncedClientIdsRef = useRef<Set<string>>(new Set());
  const mirroringRef = useRef(false);

  // Load persisted link whenever conversation changes.
  useEffect(() => {
    syncedClientIdsRef.current = new Set();
    setLink(null);
    setThread(null);
    setMessages([]);
    setError(null);
    if (!conversationId || !orgPorts?.view?.signedIn) return;
    let cancelled = false;
    void organizationClient.listThreadLinks().then((links) => {
      if (cancelled) return;
      const found = links.find((entry) => entry.conversationId === conversationId) ?? null;
      setLink(found);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [conversationId, orgPorts?.view?.signedIn]);

  // Fetch thread detail when linked, and subscribe to live thread-updated events.
  useEffect(() => {
    if (!link || !run) return;
    let cancelled = false;
    const loadThread = async () => {
      const outcome = await run(link.server, { kind: "get-thread", orgId: link.orgId, threadId: link.threadId });
      if (cancelled) return;
      if (!outcome.ok) {
        if (outcome.code === "not-found") {
          setLink(null);
          setThread(null);
          setMessages([]);
          void organizationClient.deleteThreadLink(link.conversationId).catch(() => undefined);
        }
        return;
      }
      setThread(outcome.value.thread);
      setMessages(outcome.value.messages);
      for (const msg of outcome.value.messages) syncedClientIdsRef.current.add(msg.clientMsgId);
    };
    void loadThread();

    const unsubscribe = organizationClient.onEvent((envelope) => {
      if (envelope.server !== link.server || envelope.orgId !== link.orgId) return;
      if (envelope.event.type !== "thread-updated" || envelope.event.threadId !== link.threadId) return;
      if (envelope.event.deleted) {
        setLink(null);
        setThread(null);
        setMessages([]);
        void organizationClient.deleteThreadLink(link.conversationId).catch(() => undefined);
        return;
      }
      void loadThread();
    });
    return () => { cancelled = true; unsubscribe(); };
  }, [link?.conversationId, link?.server, link?.orgId, link?.threadId, run]);

  // Auto-mirror newly completed local messages to the shared thread.
  useEffect(() => {
    if (!link || !run || !thread || mirroringRef.current) return;
    const localMessages = extractLocalTranscriptMessages(items, bot, ownerName);
    const missing = localMessages.filter((msg) => !syncedClientIdsRef.current.has(msg.clientMsgId));
    if (missing.length === 0) return;

    mirroringRef.current = true;
    const batch = missing.slice(0, 50);
    for (const msg of batch) syncedClientIdsRef.current.add(msg.clientMsgId);
    void run(link.server, {
      kind: "post-thread-messages",
      orgId: link.orgId,
      threadId: link.threadId,
      input: { messages: batch }
    }).then((outcome) => {
      if (!outcome.ok) {
        for (const msg of batch) syncedClientIdsRef.current.delete(msg.clientMsgId);
        return;
      }
      setThread(outcome.value.thread);
      setMessages((current) => mergeMessages(current, outcome.value.messages));
    }).finally(() => {
      mirroringRef.current = false;
    });
  }, [items, bot, ownerName, link, thread, run]);

  const shareAndPost = useCallback(async (text: string, mentionedMembers: readonly OrgMember[]): Promise<boolean> => {
    if (!conversationId || !run || !activeOrg) {
      setError("Sign in and join an organisation to share threads with teammates.");
      return false;
    }
    const trimmed = text.trim();
    if (!trimmed) return false;
    setBusy(true);
    setError(null);
    try {
      const history = extractLocalTranscriptMessages(items, bot, ownerName).slice(-49);
      const humanMsgId = `human:${crypto.randomUUID()}`;
      const participantUserIds = mentionedMembers.map((member) => member.userId);
      const initialMessages = [
        ...history,
        {
          clientMsgId: humanMsgId,
          authorKind: "user" as const,
          authorName: ownerName.trim() || "Owner",
          body: trimmed,
          mentions: participantUserIds
        }
      ];
      const outcome = await run(activeOrg.server, {
        kind: "create-thread",
        orgId: activeOrg.org.id,
        input: {
          title: title.trim() || "Shared thread",
          botName: bot?.name ?? null,
          botAvatar: bot?.avatar ?? null,
          participantUserIds,
          initialMessages
        }
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return false;
      }
      const created = outcome.value;
      const latestSeq = created.thread.latestSeq;
      const nextLink: SharedThreadLink = {
        conversationId,
        server: activeOrg.server,
        orgId: activeOrg.org.id,
        threadId: created.thread.id,
        lastSyncedSeq: latestSeq,
        // Mark historical turns as already known to the model; the newly posted @teammate message stays unfed.
        lastModelFedSeq: Math.max(0, latestSeq - 1)
      };
      await organizationClient.saveThreadLink(nextLink);
      for (const msg of created.messages) syncedClientIdsRef.current.add(msg.clientMsgId);
      setLink(nextLink);
      setThread(created.thread);
      setMessages(created.messages);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not share this thread.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [conversationId, run, activeOrg, items, bot, ownerName, title]);

  const postHumanMessage = useCallback(async (text: string, mentionedMembers: readonly OrgMember[]): Promise<boolean> => {
    if (!link || !run) return false;
    const trimmed = text.trim();
    if (!trimmed) return false;
    setBusy(true);
    setError(null);
    try {
      const humanMsgId = `human:${crypto.randomUUID()}`;
      const outcome = await run(link.server, {
        kind: "post-thread-messages",
        orgId: link.orgId,
        threadId: link.threadId,
        input: {
          messages: [{
            clientMsgId: humanMsgId,
            authorKind: "user",
            authorName: ownerName.trim() || "Owner",
            body: trimmed,
            mentions: mentionedMembers.map((member) => member.userId)
          }]
        }
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return false;
      }
      for (const msg of outcome.value.messages) syncedClientIdsRef.current.add(msg.clientMsgId);
      setThread(outcome.value.thread);
      setMessages((current) => mergeMessages(current, outcome.value.messages));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message to shared thread.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [link, run, ownerName]);

  const addParticipants = useCallback(async (userIds: readonly string[]): Promise<boolean> => {
    if (!link || !run || userIds.length === 0) return false;
    setBusy(true);
    setError(null);
    try {
      const outcome = await run(link.server, {
        kind: "add-thread-participants",
        orgId: link.orgId,
        threadId: link.threadId,
        input: { userIds: [...userIds] }
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return false;
      }
      setThread(outcome.value.thread);
      return true;
    } finally {
      setBusy(false);
    }
  }, [link, run]);

  const removeParticipant = useCallback(async (userId: string): Promise<boolean> => {
    if (!link || !run) return false;
    setBusy(true);
    setError(null);
    try {
      const outcome = await run(link.server, {
        kind: "remove-thread-participant",
        orgId: link.orgId,
        threadId: link.threadId,
        userId
      });
      if (!outcome.ok) {
        setError(outcome.message);
        return false;
      }
      setThread(outcome.value.thread);
      return true;
    } finally {
      setBusy(false);
    }
  }, [link, run]);

  const markModelFed = useCallback(async (upToSeq: number): Promise<void> => {
    if (!link) return;
    const nextSeq = Math.max(link.lastModelFedSeq, upToSeq);
    if (nextSeq === link.lastModelFedSeq) return;
    const updated: SharedThreadLink = { ...link, lastSyncedSeq: Math.max(link.lastSyncedSeq, nextSeq), lastModelFedSeq: nextSeq };
    setLink(updated);
    await organizationClient.saveThreadLink(updated).catch(() => undefined);
  }, [link]);

  const stopSharing = useCallback(async (): Promise<void> => {
    if (!link || !run) return;
    setBusy(true);
    setError(null);
    try {
      const outcome = await run(link.server, { kind: "delete-thread", orgId: link.orgId, threadId: link.threadId });
      if (!outcome.ok && outcome.code !== "not-found") {
        setError(outcome.message);
        return;
      }
      await organizationClient.deleteThreadLink(link.conversationId);
      setLink(null);
      setThread(null);
      setMessages([]);
    } finally {
      setBusy(false);
    }
  }, [link, run]);

  const markRead = useCallback(async (): Promise<void> => {
    if (!link || !run || !thread || thread.unreadCount === 0) return;
    const outcome = await run(link.server, {
      kind: "mark-thread-read",
      orgId: link.orgId,
      threadId: link.threadId,
      input: { lastReadSeq: thread.latestSeq }
    });
    if (outcome.ok) {
      setThread((current) => current ? { ...current, lastReadSeq: outcome.value.lastReadSeq, unreadCount: 0, hasUnreadMention: false } : current);
    }
  }, [link, run, thread]);

  const unfedMessages = useMemo(
    () => (link ? unfedDiscussionMessages(messages, link.lastModelFedSeq) : []),
    [link, messages]
  );

  return {
    link,
    thread,
    messages,
    unfedMessages,
    busy,
    error,
    shareAndPost,
    postHumanMessage,
    addParticipants,
    removeParticipant,
    markModelFed,
    stopSharing,
    markRead
  };
}

function mergeMessages(existing: readonly SharedThreadMessage[], incoming: readonly SharedThreadMessage[]): SharedThreadMessage[] {
  const bySeq = new Map<number, SharedThreadMessage>();
  for (const msg of existing) bySeq.set(msg.seq, msg);
  for (const msg of incoming) bySeq.set(msg.seq, msg);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}
