import type { SharedThreadDetailResponse } from "@shared/types/org-server/threads.types";
import { describe, expect, it } from "vitest";
import { ADA, BOB, CY, createCoreHarness, orgWith } from "./fakes/coreHarness";

describe("shared threads", () => {
  it("shares a thread with invited participants, enforces participant-only ACL, and supports human replies", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "member"]]);

    const createdOutcome = h.core.execute(ADA, {
      kind: "create-thread",
      input: {
        title: "Keep v1 webhook?",
        botName: "Nora",
        botAvatar: null,
        participantUserIds: [BOB.userId],
        initialMessages: [
          { clientMsgId: "turn_0001", authorKind: "user", body: "Should we deprecate v1?", mentions: [] },
          { clientMsgId: "turn_0002", authorKind: "assistant", authorName: "Nora", body: "Acme still calls it.", mentions: [] },
          { clientMsgId: "turn_0003", authorKind: "user", body: "@Bob can you confirm?", mentions: [BOB.userId] }
        ]
      }
    });
    expect(createdOutcome.result.ok).toBe(true);
    if (!createdOutcome.result.ok) throw new Error("expected ok");
    const created = createdOutcome.result.value as SharedThreadDetailResponse;
    const threadId = created.thread.id;

    expect(created.messages).toHaveLength(3);
    expect(created.thread.latestSeq).toBe(3);
    expect(created.thread.unreadCount).toBe(0);
    // Scoped WebSocket event goes only to Ada and Bob, never Cy.
    expect(createdOutcome.effects.threadEvents).toHaveLength(1);
    expect(createdOutcome.effects.threadEvents[0]?.recipientUserIds.slice().sort()).toEqual([ADA.userId, BOB.userId]);
    expect(createdOutcome.effects.threadEvents[0]?.event.mentionedUserIds).toEqual([BOB.userId]);

    // Non-participant org member Cy cannot list or read the thread.
    const cyList = h.ok(CY, { kind: "list-threads" }) as { threads: unknown[] };
    expect(cyList.threads).toHaveLength(0);
    expect(h.call(CY, { kind: "get-thread", threadId })).toMatchObject({ ok: false, code: "not-found" });

    // Bob sees the thread with unread count and mention flag.
    const bobList = h.ok(BOB, { kind: "list-threads" }) as { threads: Array<{ id: string; unreadCount: number; hasUnreadMention: boolean }> };
    expect(bobList.threads).toHaveLength(1);
    expect(bobList.threads[0]?.unreadCount).toBe(3);
    expect(bobList.threads[0]?.hasUnreadMention).toBe(true);

    // Bob cannot sync assistant turns.
    expect(h.call(BOB, {
      kind: "post-thread-messages",
      threadId,
      input: { messages: [{ clientMsgId: "bob_fake_ai", authorKind: "assistant", body: "Fake", mentions: [] }] }
    })).toMatchObject({ ok: false, code: "forbidden" });

    // Bob posts a human reply; idempotent on retry.
    const reply = h.ok(BOB, {
      kind: "post-thread-messages",
      threadId,
      input: { messages: [{ clientMsgId: "bob_reply_1", authorKind: "user", body: "Yes, keep v1 until Q2.", mentions: [ADA.userId] }] }
    }) as SharedThreadDetailResponse;
    expect(reply.messages[0]?.seq).toBe(4);
    expect(reply.messages[0]?.authorUserId).toBe(BOB.userId);

    const retry = h.ok(BOB, {
      kind: "post-thread-messages",
      threadId,
      input: { messages: [{ clientMsgId: "bob_reply_1", authorKind: "user", body: "Yes, keep v1 until Q2.", mentions: [ADA.userId] }] }
    }) as SharedThreadDetailResponse;
    expect(retry.messages[0]?.seq).toBe(4);
    expect(retry.thread.latestSeq).toBe(4);

    // Ada fetches incrementally with afterSeq=3 and marks read.
    const delta = h.ok(ADA, { kind: "get-thread", threadId, afterSeq: 3 }) as SharedThreadDetailResponse;
    expect(delta.messages).toHaveLength(1);
    expect(delta.messages[0]?.body).toBe("Yes, keep v1 until Q2.");
    expect(delta.thread.unreadCount).toBe(1);
    expect(delta.thread.hasUnreadMention).toBe(true);

    h.ok(ADA, { kind: "mark-thread-read", threadId, lastReadSeq: 4 });
    const adaAfterRead = h.ok(ADA, { kind: "get-thread", threadId, afterSeq: 4 }) as SharedThreadDetailResponse;
    expect(adaAfterRead.thread.unreadCount).toBe(0);
    expect(adaAfterRead.thread.hasUnreadMention).toBe(false);
  });

  it("auto-adds newly @mentioned org members on owner post and supports owner unsharing", () => {
    const h = createCoreHarness();
    orgWith(h, [[BOB, "member"], [CY, "member"]]);

    const created = h.ok(ADA, {
      kind: "create-thread",
      input: { title: "Release check", participantUserIds: [BOB.userId], initialMessages: [] }
    }) as SharedThreadDetailResponse;
    const threadId = created.thread.id;

    // Owner mentions Cy -> Cy is automatically added as a participant.
    h.ok(ADA, {
      kind: "post-thread-messages",
      threadId,
      input: { messages: [{ clientMsgId: "ada_ping_cy", authorKind: "user", body: "@Cy loop in?", mentions: [CY.userId] }] }
    });
    const cyDetail = h.ok(CY, { kind: "get-thread", threadId }) as SharedThreadDetailResponse;
    expect(cyDetail.thread.hasUnreadMention).toBe(true);
    expect(cyDetail.messages).toHaveLength(1);

    // Participant cannot delete the thread, only owner can.
    expect(h.call(BOB, { kind: "delete-thread", threadId })).toMatchObject({ ok: false, code: "forbidden" });
    const deletedOutcome = h.core.execute(ADA, { kind: "delete-thread", threadId });
    expect(deletedOutcome.result.ok).toBe(true);
    expect(deletedOutcome.effects.threadEvents[0]?.event.deleted).toBe(true);
    expect(deletedOutcome.effects.threadEvents[0]?.recipientUserIds.slice().sort()).toEqual([ADA.userId, BOB.userId, CY.userId]);
    expect(h.call(BOB, { kind: "get-thread", threadId })).toMatchObject({ ok: false, code: "not-found" });
  });
});
