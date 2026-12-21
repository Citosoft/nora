import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createOrgThreadsCoordinator } from "@main/org-server/threads";
import type { EventSubscription } from "@main/types/execution/engine.types";
import type { OrganizationService } from "@main/types/org-server/service.types";
import type { SharedThreadLinksPort } from "@main/types/org-server/threads.types";
import { projectInbox } from "@shared/inbox/projection";
import type { SharedThreadLink } from "@shared/types/org-server/threads.types";
import { buildThreadAppLink, buildThreadWebLink, parseThreadAppLink } from "@shared/org-server/threadLinks";
import { stripSharedThreadDiscussionPrompt } from "@shared/org-server/threads";
import type { InboxLedger } from "@shared/types/inbox/inbox.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { SharedThreadMessage } from "@shared/types/org-server/threads.types";
import {
  buildContinueWithNoraPrompt,
  extractMentionedOrgMembers,
  unfedDiscussionMessages
} from "@/components/app/logic/organizations/sharedThreadSync";

const MEMBERS: readonly OrgMember[] = [
  { userId: "user_sarah", name: "Sarah", email: "sarah@acme.com", role: "member", joinedAt: "2026-12-01T00:00:00.000Z" },
  { userId: "user_sarah_c", name: "Sarah Connor", email: "sconnor@acme.com", role: "admin", joinedAt: "2026-12-01T00:00:00.000Z" },
  { userId: "user_bob", name: null, email: "bob@acme.com", role: "member", joinedAt: "2026-12-01T00:00:00.000Z" }
];

describe("sharedThreadSync", () => {
  it("extracts @mentioned org members with boundary checks and longest-name matching", () => {
    const mentioned = extractMentionedOrgMembers("Hey @Sarah Connor and @bob, check email@sarah.com", MEMBERS);
    assert.deepEqual(mentioned.map((m) => m.userId).sort(), ["user_bob", "user_sarah_c"]);
  });

  it("filters unfed human discussion messages and builds Continue with Nora prompts", () => {
    const messages: SharedThreadMessage[] = [
      { seq: 1, clientMsgId: "local:m1", authorKind: "user", authorUserId: "user_dan", authorName: "Daniel", botAvatar: null, body: "Old", mentions: [], createdAt: "2026-12-14T10:00:00.000Z" },
      { seq: 2, clientMsgId: "local:m2", authorKind: "assistant", authorUserId: null, authorName: "Nora", botAvatar: null, body: "Reply", mentions: [], createdAt: "2026-12-14T10:01:00.000Z" },
      { seq: 3, clientMsgId: "human:1", authorKind: "user", authorUserId: "user_dan", authorName: "Daniel", botAvatar: null, body: "@Sarah keep v1?", mentions: ["user_sarah"], createdAt: "2026-12-14T10:02:00.000Z" },
      { seq: 4, clientMsgId: "reply:1", authorKind: "user", authorUserId: "user_sarah", authorName: "Sarah", botAvatar: null, body: "Yes, keep v1 until Q2.", mentions: ["user_dan"], createdAt: "2026-12-14T10:03:00.000Z" }
    ];
    const unfed = unfedDiscussionMessages(messages, 2);
    assert.deepEqual(unfed.map((m) => m.seq), [3, 4]);
    const prompt = buildContinueWithNoraPrompt(unfed, "Please update the migration plan.");
    assert.match(prompt, /\[Team discussion in this thread/);
    assert.match(prompt, /Daniel: @Sarah keep v1\?/);
    assert.match(prompt, /Sarah: Yes, keep v1 until Q2\./);
    assert.match(prompt, /Please update the migration plan\./);
    assert.equal(stripSharedThreadDiscussionPrompt(buildContinueWithNoraPrompt(unfed)), null);
    assert.equal(stripSharedThreadDiscussionPrompt(prompt), "Please update the migration plan.");
  });
});

describe("org-thread inbox projection", () => {
  it("projects unread @mentions as needs-you and unread replies without mention as update", () => {
    const ledger: InboxLedger = { version: 1, baselineAt: "2026-12-14T00:00:00.000Z", marks: {} };
    const { snapshot } = projectInbox({
      summaries: [],
      requests: [],
      workflows: [],
      connectors: [],
      alerts: [],
      orgThreads: [
        {
          server: "https://teams.withnora.run",
          orgId: "org_aaaaaaaaaaaaaaaaaaaa",
          orgName: "Acme",
          threadId: "thr_11111111111111111111",
          title: "Keep v1 webhook?",
          authorName: "Daniel",
          preview: "@Sarah can you confirm?",
          unreadCount: 1,
          hasUnreadMention: true,
          updatedAt: "2026-12-14T10:02:00.000Z"
        },
        {
          server: "https://teams.withnora.run",
          orgId: "org_aaaaaaaaaaaaaaaaaaaa",
          orgName: "Acme",
          threadId: "thr_22222222222222222222",
          title: "Release notes",
          authorName: "Bob",
          preview: "Looks good",
          unreadCount: 2,
          hasUnreadMention: false,
          updatedAt: "2026-12-14T10:05:00.000Z"
        }
      ],
      previews: new Map()
    }, ledger, "2026-12-14T10:10:00.000Z");

    assert.equal(snapshot.items.length, 2);
    const mentionItem = snapshot.items.find((i) => i.kind === "org-thread" && i.threadId === "thr_11111111111111111111");
    const replyItem = snapshot.items.find((i) => i.kind === "org-thread" && i.threadId === "thr_22222222222222222222");
    assert.equal(mentionItem?.kind === "org-thread" ? mentionItem.tier : null, "needs-you");
    assert.equal(replyItem?.kind === "org-thread" ? replyItem.tier : null, "update");
  });
});

describe("shared thread links", () => {
  it("round-trips Nora Cloud and self-hosted thread links", () => {
    const cloud = { server: "https://teams.withnora.run", orgId: "org_aaaaaaaaaaaaaaaaaaaa", threadId: "thr_11111111111111111111" };
    assert.equal(buildThreadWebLink(cloud), "https://teams.withnora.run/thread/org_aaaaaaaaaaaaaaaaaaaa/thr_11111111111111111111");
    assert.deepEqual(parseThreadAppLink(buildThreadAppLink(cloud)), cloud);

    const selfHosted = { server: "https://nora.acme.com", orgId: "org_aaaaaaaaaaaaaaaaaaaa", threadId: "thr_11111111111111111111" };
    assert.deepEqual(parseThreadAppLink(buildThreadAppLink(selfHosted)), selfHosted);
    assert.equal(parseThreadAppLink("nora://thread/bad/id"), null);
  });
});

describe("createOrgThreadsCoordinator background mirroring", () => {
  it("mirrors completed turns for linked conversations and deduplicates repeated item events", async () => {
    const links: SharedThreadLink[] = [{
      conversationId: "conv_1",
      server: "https://teams.withnora.run",
      orgId: "org_aaaaaaaaaaaaaaaaaaaa",
      threadId: "thr_11111111111111111111",
      lastSyncedSeq: 2,
      lastModelFedSeq: 2
    }];
    const linksStore: SharedThreadLinksPort = {
      list: async () => [...links],
      save: async (link) => { links.push(link); return link; },
      remove: async (id) => {
        const idx = links.findIndex((l) => l.conversationId === id);
        if (idx >= 0) links.splice(idx, 1);
      }
    };
    const posted: unknown[] = [];
    const fakeService = {
      run: async (_server: string, action: { kind: string; input?: unknown }) => {
        if (action.kind === "post-thread-messages") {
          posted.push(action.input);
          return { ok: true, value: { thread: {}, messages: [] } };
        }
        return { ok: true, value: { threads: [] } };
      },
      view: () => ({ signedIn: true, servers: [], activeOrg: null, pendingInvite: null })
    } as unknown as OrganizationService;

    let subscriber: EventSubscription | null = null;
    const coordinator = createOrgThreadsCoordinator({
      organizations: () => fakeService,
      linksStore,
      host: {
        subscribe: (sub) => { subscriber = sub; return () => { subscriber = null; }; },
        eventCursor: () => 0,
        header: () => null
      },
      ownerName: () => "Daniel",
      onInboxChanged: () => undefined
    });

    // Wait for initial linksStore.list() microtask to populate cache.
    await new Promise((resolve) => setTimeout(resolve, 10));

    const emitItem = (conversationId: string, id: string, complete: boolean) => {
      subscriber?.onEvent({
        schemaVersion: 1,
        id: `evt_${id}`,
        cursor: 1,
        conversationId,
        at: "2026-12-16T16:00:00.000Z",
        payload: {
          kind: "item",
          item: {
            kind: "message",
            id,
            runId: "run_1",
            role: "assistant",
            text: "Background answer",
            complete,
            createdAt: "2026-12-16T16:00:00.000Z"
          }
        }
      });
    };

    emitItem("conv_1", "msg_streaming", false);
    emitItem("conv_other", "msg_other", true);
    emitItem("conv_1", "msg_done", true);
    emitItem("conv_1", "msg_done", true); // duplicate should be ignored

    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(posted.length, 1);
    assert.deepEqual(posted[0], {
      messages: [{
        clientMsgId: "local:msg_done",
        authorKind: "assistant",
        authorName: "Nora",
        botAvatar: null,
        body: "Background answer",
        mentions: []
      }]
    });
    coordinator.dispose();
  });
});
