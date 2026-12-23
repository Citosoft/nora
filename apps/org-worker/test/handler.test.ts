import { listActivityResponseSchema } from "@shared/org-server/activity";
import { approvalEnvelopeSchema, listApprovalsResponseSchema } from "@shared/org-server/approvals";
import { ORG_SERVER_DISCOVERY_PATH } from "@shared/org-server/constants";
import { orgServerErrorSchema } from "@shared/org-server/errors";
import { libraryVersionBodyResponseSchema, publishLibraryItemResponseSchema, recordInstallResponseSchema } from "@shared/org-server/library";
import {
  acceptInviteResponseSchema,
  createInviteResponseSchema,
  createOrgResponseSchema,
  listOrgsResponseSchema,
  orgDetailSchema,
  orgDiscoverySchema
} from "@shared/org-server/organizations";
import {
  deleteSharedThreadResponseSchema,
  listSharedThreadsResponseSchema,
  markSharedThreadReadResponseSchema,
  postSharedThreadMessagesResponseSchema,
  sharedThreadDetailResponseSchema
} from "@shared/org-server/threads";
import { ingestUsageResponseSchema, usageSummarySchema } from "@shared/org-server/usage";
import { describe, expect, it } from "vitest";
import { ADA, BOB } from "./fakes/coreHarness";
import { createHttpHarness, SERVER_ORIGIN } from "./fakes/httpHarness";
import { usageRecord } from "./fakes/usageRecords";
import type { HttpHarness } from "./types/httpHarness.types";

function code(json: unknown): string {
  return orgServerErrorSchema.parse(json).error.code;
}

/** Ada creates "Acme" and Bob joins it as a builder through an invite. */
async function acmeWithBob(h: HttpHarness): Promise<string> {
  const created = createOrgResponseSchema.parse((await h.send(ADA, "POST", "/v1/orgs", { name: "Acme" })).json);
  const orgId = created.org.id;
  const invite = createInviteResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/invites`, { role: "builder" })).json);
  const joined = await h.send(BOB, "POST", `/v1/orgs/${orgId}/join`, { code: invite.code });
  expect(acceptInviteResponseSchema.parse(joined.json).org.role).toBe("builder");
  return orgId;
}

describe("org server HTTP", () => {
  it("serves discovery without sign-in", async () => {
    const h = createHttpHarness();
    const response = await h.handle(new Request(`${SERVER_ORIGIN}${ORG_SERVER_DISCOVERY_PATH}`));
    expect(orgDiscoverySchema.parse(await response.json())).toMatchObject({ service: "nora-org-server", name: "Acme Nora" });
  });

  it("announces the web admin only while it is turned on", async () => {
    const capabilities = async (webAdmin: boolean) => {
      const response = await createHttpHarness({ webAdmin }).handle(new Request(`${SERVER_ORIGIN}${ORG_SERVER_DISCOVERY_PATH}`));
      return orgDiscoverySchema.parse(await response.json()).capabilities;
    };
    expect(await capabilities(true)).toContain("web-admin");
    expect(await capabilities(false)).not.toContain("web-admin");
  });

  it("refuses missing tokens, tokens for other servers and browsers", async () => {
    const h = createHttpHarness();
    expect((await h.handle(new Request(`${SERVER_ORIGIN}/v1/orgs`))).status).toBe(401);
    const otherServer = await h.token(ADA, "https://teams.withnora.run");
    const replayed = await h.handle(new Request(`${SERVER_ORIGIN}/v1/orgs`, { headers: { Authorization: `Bearer ${otherServer}` } }));
    expect(replayed.status).toBe(401);
    const browser = await h.handle(new Request(`${SERVER_ORIGIN}/v1/orgs`, {
      headers: { Authorization: `Bearer ${await h.token(ADA)}`, Origin: "https://evil.example" }
    }));
    expect(browser.status).toBe(403);
  });

  it("creates an org, joins by invite, and lists it for both members", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    for (const actor of [ADA, BOB]) {
      const list = listOrgsResponseSchema.parse((await h.send(actor, "GET", "/v1/orgs")).json);
      expect(list.orgs.map((org) => org.id)).toEqual([orgId]);
    }
    const org = orgDetailSchema.parse((await h.send(BOB, "GET", `/v1/orgs/${orgId}`)).json);
    expect(org.members.map((member) => [member.userId, member.role])).toEqual([[ADA.userId, "owner"], [BOB.userId, "builder"]]);
  });

  it("shares a library item between members", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    const definition = { name: "Pipeline bot", instructions: "Summarise the pipeline", connectorIds: ["hubspot"] };
    const published = await h.send(BOB, "POST", `/v1/orgs/${orgId}/library`, {
      kind: "bot", name: "Pipeline bot", requirements: { connectors: ["hubspot"] }, definition
    });
    expect(published.status).toBe(201);
    const { item, version } = publishLibraryItemResponseSchema.parse(published.json);
    const fetched = libraryVersionBodyResponseSchema.parse((await h.send(ADA, "GET", `/v1/orgs/${orgId}/library/${item.id}/versions/1`)).json);
    expect(fetched.definition).toEqual(definition);
    expect(fetched.version.contentHash).toBe(version.contentHash);
    const installed = recordInstallResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/library/${item.id}/installs`, { version: 1 })).json);
    expect(installed.item.installedVersion).toBe(1);
  });

  it("routes an approval to a teammate and records the answer in activity", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    const created = approvalEnvelopeSchema.parse((await h.send(BOB, "POST", `/v1/orgs/${orgId}/approvals`, {
      title: "Send the quote", approver: { kind: "user", userId: ADA.userId },
      source: { kind: "workflow", workflowName: "Quotes", runId: "run-1", stageId: "approve" }
    })).json);
    const forAda = listApprovalsResponseSchema.parse((await h.send(ADA, "GET", `/v1/orgs/${orgId}/approvals?scope=for-me`)).json);
    expect(forAda.approvals.map((approval) => approval.id)).toEqual([created.approval.id]);
    const answered = await h.send(ADA, "POST", `/v1/orgs/${orgId}/approvals/${created.approval.id}/respond`, { decision: "approved" });
    expect(approvalEnvelopeSchema.parse(answered.json).approval.status).toBe("approved");
    const activity = listActivityResponseSchema.parse((await h.send(BOB, "GET", `/v1/orgs/${orgId}/activity?limit=1`)).json);
    expect(activity.events[0]?.payload).toMatchObject({ kind: "approval.responded", decision: "approved" });
    const members = listActivityResponseSchema.parse((await h.send(BOB, "GET", `/v1/orgs/${orgId}/activity?category=member`)).json);
    expect(new Set(members.events.map((event) => event.payload.kind))).toEqual(new Set(["member.joined"]));
    expect((await h.send(BOB, "GET", `/v1/orgs/${orgId}/activity?category=nonsense`)).status).toBe(400);
  });

  it("drops a removed member's access and org list entry", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    expect((await h.send(ADA, "DELETE", `/v1/orgs/${orgId}/members/${BOB.userId}`)).status).toBe(200);
    expect(code((await h.send(BOB, "GET", `/v1/orgs/${orgId}`)).json)).toBe("not-found");
    expect(listOrgsResponseSchema.parse((await h.send(BOB, "GET", "/v1/orgs")).json).orgs).toEqual([]);
  });

  it("hands WebSocket upgrades to the org only for members", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    const upgrade = async (token: string) => h.handle(new Request(`${SERVER_ORIGIN}/v1/orgs/${orgId}/events`, {
      headers: { Authorization: `Bearer ${token}`, Upgrade: "websocket" }
    }));
    expect((await upgrade(await h.token(BOB))).status).toBe(200);
    const stranger = { userId: "user_stranger", email: null, emailVerified: false, name: null };
    expect((await upgrade(await h.token(stranger))).status).toBe(404);
    expect((await h.send(BOB, "GET", `/v1/orgs/${orgId}/events`)).status).toBe(400);
  });

  it("serves a join page that opens Nora for a valid invite", async () => {
    const h = createHttpHarness();
    const created = createOrgResponseSchema.parse((await h.send(ADA, "POST", "/v1/orgs", { name: "Acme <Sales>" })).json);
    const openRes = await h.send(ADA, "POST", `/v1/orgs/${created.org.id}/invites`, { role: "member" });
    expect("email" in (openRes.json as { invite: Record<string, unknown> }).invite).toBe(false);
    const invite = createInviteResponseSchema.parse(openRes.json);
    const page = await h.handle(new Request(`${SERVER_ORIGIN}/join/${created.org.id}/${invite.code}`, { headers: { Origin: "https://x.example" } }));
    const html = await page.text();
    expect(page.status).toBe(200);
    expect(page.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(html).toContain("Join <strong>Acme &lt;Sales&gt;</strong> on Nora");
    expect(html).toContain(`href="nora://join/${created.org.id}/${invite.code}?server=https%3A%2F%2Fnora.acme.com"`);
    expect(html).toContain(`href="/admin/join/${created.org.id}/${invite.code}"`);
    expect(html).not.toContain("<script");
  });

  it("previews an invite for someone signed in without joining them", async () => {
    const h = createHttpHarness();
    const { org } = createOrgResponseSchema.parse((await h.send(ADA, "POST", "/v1/orgs", { name: "Acme" })).json);
    const invite = createInviteResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${org.id}/invites`, { role: "builder" })).json);
    const preview = async (orgId: string, inviteCode: string) => (await h.send(BOB, "POST", `/v1/orgs/${orgId}/join/preview`, { code: inviteCode })).json;
    expect(await preview(org.id, invite.code)).toEqual({ preview: { status: "valid", orgName: "Acme", role: "builder" } });
    expect(await preview(org.id, "x".repeat(32))).toEqual({ preview: { status: "invalid" } });
    expect(await preview("org_zzzzzzzzzzzzzzzzzzzz", invite.code)).toEqual({ preview: { status: "invalid" } });
    expect((await h.send(BOB, "GET", `/v1/orgs/${org.id}`)).status).not.toBe(200);
  });

  it("offers the browser only while the web admin is turned on", async () => {
    const h = createHttpHarness({ webAdmin: false });
    const { org } = createOrgResponseSchema.parse((await h.send(ADA, "POST", "/v1/orgs", { name: "Acme" })).json);
    const invite = createInviteResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${org.id}/invites`, { role: "member" })).json);
    for (const path of [`/join/${org.id}/${invite.code}`, `/approve/${org.id}/apr_cccccccccccccccccccc`]) {
      const page = await h.handle(new Request(`${SERVER_ORIGIN}${path}`));
      expect(page.status).toBe(200);
      expect(await page.text()).not.toContain("/admin");
    }
  });

  it("reveals nothing about an org for unknown or revoked invites", async () => {
    const h = createHttpHarness();
    const created = createOrgResponseSchema.parse((await h.send(ADA, "POST", "/v1/orgs", { name: "Globex" })).json);
    const orgId = created.org.id;
    const invite = createInviteResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/invites`, { role: "member" })).json);
    await h.send(ADA, "DELETE", `/v1/orgs/${orgId}/invites/${invite.invite.id}`);
    for (const path of [`/join/${orgId}/${invite.code}`, `/join/${orgId}/${"x".repeat(32)}`, "/join/not-an-org/abc"]) {
      const page = await h.handle(new Request(`${SERVER_ORIGIN}${path}`));
      const html = await page.text();
      expect(page.status).toBe(404);
      expect(html).not.toContain("Globex");
      expect(html).toContain("can't be used");
    }
  });

  it("validates IDs and methods", async () => {
    const h = createHttpHarness();
    expect(code((await h.send(ADA, "GET", "/v1/orgs/not-an-org")).json)).toBe("invalid");
    expect((await h.send(ADA, "PUT", "/v1/orgs")).status).toBe(405);
  });

  it("allows only owners to delete an organisation and removes it from every member's list", async () => {
    const h = createHttpHarness();
    const created = await h.send(ADA, "POST", "/v1/orgs", { name: "Temp Org" });
    expect(created.status).toBe(201);
    const orgId = createOrgResponseSchema.parse(created.json).org.id;

    expect(code((await h.send(ADA, "POST", `/v1/orgs/${orgId}/invites`, { role: "admin" })).json)).toBe("invalid");
    const invite = createInviteResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/invites`, { role: "admin", email: BOB.email })).json);
    expect((await h.send(BOB, "POST", `/v1/orgs/${orgId}/join`, { code: invite.code })).status).toBe(200);

    // Non-owner admin cannot delete.
    const refused = await h.send(BOB, "DELETE", `/v1/orgs/${orgId}`);
    expect(refused.status).toBe(403);
    expect(code(refused.json)).toBe("forbidden");

    // Owner deletes the org.
    const deleted = await h.send(ADA, "DELETE", `/v1/orgs/${orgId}`);
    expect(deleted.status).toBe(200);
    expect(deleted.json).toEqual({ deleted: true, orgId });

    // Both members no longer list it, and detail returns 404.
    expect(listOrgsResponseSchema.parse((await h.send(ADA, "GET", "/v1/orgs")).json)).toEqual({ orgs: [] });
    expect(listOrgsResponseSchema.parse((await h.send(BOB, "GET", "/v1/orgs")).json)).toEqual({ orgs: [] });
    expect((await h.send(ADA, "GET", `/v1/orgs/${orgId}`)).status).toBe(404);
  });

  it("restricts reading an approval to its requester and eligible approvers, and syncs org renames", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    const carol = { userId: "user_carol", email: "carol@acme.com", emailVerified: true, name: "Carol" };
    const invite = createInviteResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/invites`, { role: "member" })).json);
    expect((await h.send(carol, "POST", `/v1/orgs/${orgId}/join`, { code: invite.code })).status).toBe(200);

    // Bob requests an approval specifically addressed to Ada (owner).
    const created = await h.send(BOB, "POST", `/v1/orgs/${orgId}/approvals`, {
      title: "Sensitive payroll run",
      message: "Confidential figures",
      approver: { kind: "user", userId: ADA.userId },
      source: { kind: "workflow", workflowName: "Payroll", runId: "run_1", stageId: "approve" },
      expiresInHours: 24
    });
    expect(created.status).toBe(201);
    const approvalId = (created.json as { approval: { id: string } }).approval.id;

    // Requester (Bob) and approver (Ada) can read it; unrelated member (Carol) is forbidden.
    expect((await h.send(BOB, "GET", `/v1/orgs/${orgId}/approvals/${approvalId}`)).status).toBe(200);
    expect((await h.send(ADA, "GET", `/v1/orgs/${orgId}/approvals/${approvalId}`)).status).toBe(200);
    expect((await h.send(carol, "GET", `/v1/orgs/${orgId}/approvals/${approvalId}`)).status).toBe(403);

    // Renaming the org updates every member's org list.
    expect((await h.send(ADA, "PATCH", `/v1/orgs/${orgId}`, { name: "Acme Holdings" })).status).toBe(200);
    expect(listOrgsResponseSchema.parse((await h.send(carol, "GET", "/v1/orgs")).json).orgs[0]?.name).toBe("Acme Holdings");
  });

  it("persists document and link attachments on approvals and rejects unsafe link schemes", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);

    const bad = await h.send(BOB, "POST", `/v1/orgs/${orgId}/approvals`, {
      title: "Bad link",
      message: "Check link",
      approver: { kind: "role", role: "admin" },
      source: { kind: "workflow", workflowName: "Release", runId: "run_bad", stageId: "gate" },
      attachments: [{ kind: "link", label: "XSS", url: "javascript:alert(1)" }]
    });
    expect(bad.status).toBe(400);

    const created = await h.send(BOB, "POST", `/v1/orgs/${orgId}/approvals`, {
      title: "Release notes sign-off",
      message: "## Summary\n\nReady to publish.",
      approver: { kind: "role", role: "admin" },
      source: { kind: "workflow", workflowName: "Release", runId: "run_good", stageId: "gate" },
      attachments: [
        { kind: "document", title: "CHANGELOG.md", content: "# v2.3\n- Team approvals", path: "CHANGELOG.md" },
        { kind: "link", label: "Preview", url: "https://preview.withnora.run/v2.3" }
      ]
    });
    expect(created.status).toBe(201);
    const id = (created.json as { approval: { id: string } }).approval.id;
    const fetched = await h.send(ADA, "GET", `/v1/orgs/${orgId}/approvals/${id}`);
    expect(fetched.status).toBe(200);
    expect((fetched.json as { approval: { attachments: unknown[] } }).approval.attachments).toEqual([
      { kind: "document", title: "CHANGELOG.md", content: "# v2.3\n- Team approvals", path: "CHANGELOG.md" },
      { kind: "link", label: "Preview", url: "https://preview.withnora.run/v2.3" }
    ]);

    // Approve with edits persists editedMessage and editedDocuments in the response.
    const responded = await h.send(ADA, "POST", `/v1/orgs/${orgId}/approvals/${id}/respond`, {
      decision: "approved",
      comment: "Tightened wording",
      editedMessage: "## Summary\n\nApproved with minor polish.",
      editedDocuments: [{ path: "CHANGELOG.md", content: "# v2.3\n- Polished team approvals" }]
    });
    expect(responded.status).toBe(200);
    const resp = (responded.json as { approval: { response: { editedMessage?: string; editedDocuments?: unknown[] } } }).approval.response;
    expect(resp.editedMessage).toBe("## Summary\n\nApproved with minor polish.");
    expect(resp.editedDocuments).toEqual([{ path: "CHANGELOG.md", content: "# v2.3\n- Polished team approvals" }]);

    // Public approve handoff page returns a clean nora://approve deep link without leaking confidential content.
    const page = await h.handle(new Request(`${SERVER_ORIGIN}/approve/${orgId}/${id}`));
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain(`nora://approve/${orgId}/${id}`);
    expect(html).toContain(`href="/admin/orgs/${orgId}/approvals/${id}"`);
    expect(html).not.toContain("Release notes sign-off");
    expect(html).not.toContain("CHANGELOG.md");
  });

  it("manages connector governance policies and hides webhook URLs from non-admins", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);

    // Non-admin Bob cannot update policies.
    const refused = await h.send(BOB, "PATCH", `/v1/orgs/${orgId}/policy`, { rules: [], approvalWebhook: null });
    expect(refused.status).toBe(403);

    // Owner Ada saves a rule + Slack webhook.
    const updated = await h.send(ADA, "PATCH", `/v1/orgs/${orgId}/policy`, {
      rules: [
        { id: "rule_send_email", connector: "gmail", toolPattern: "send_*", action: "require-approval", approver: { kind: "role", role: "admin" }, reason: "External emails need sign-off." }
      ],
      approvalWebhook: { url: "https://hooks.slack.com/services/T000/B000/secret", enabled: true }
    });
    expect(updated.status).toBe(200);

    // Admin sees full policy including webhook; regular member sees rules but NOT the secret webhook URL.
    const adaView = (await h.send(ADA, "GET", `/v1/orgs/${orgId}/policy`)).json as { policy: { rules: unknown[]; approvalWebhook: { url: string } | null } };
    expect(adaView.policy.rules).toHaveLength(1);
    expect(adaView.policy.approvalWebhook?.url).toBe("https://hooks.slack.com/services/T000/B000/secret");

    const bobView = (await h.send(BOB, "GET", `/v1/orgs/${orgId}/policy`)).json as { policy: { rules: unknown[]; approvalWebhook: unknown } };
    expect(bobView.policy.rules).toHaveLength(1);
    expect(bobView.policy.approvalWebhook).toBeNull();

    // Private / HTTP webhook URLs are rejected.
    const badWebhook = await h.send(ADA, "PATCH", `/v1/orgs/${orgId}/policy`, {
      rules: [],
      approvalWebhook: { url: "http://127.0.0.1:8080/hook", enabled: true }
    });
    expect(badWebhook.status).toBe(400);
  });

  it("ingests usage records and summarises them by scope", async () => {
    const h = createHttpHarness();
    const orgId = await acmeWithBob(h);
    const records = [usageRecord("turn_0001", "2026-11-30T10:00:00.000Z")];
    const ingested = await h.send(BOB, "POST", `/v1/orgs/${orgId}/usage`, { records });
    expect(ingestUsageResponseSchema.parse(ingested.json)).toEqual({ accepted: 1, duplicates: 0, rejected: 0 });
    // Identity comes from the token: a body naming another owner is refused by the strict contract.
    const spoofed = await h.send(BOB, "POST", `/v1/orgs/${orgId}/usage`, { records, userId: ADA.userId });
    expect(code(spoofed.json)).toBe("invalid");

    const path = `/v1/orgs/${orgId}/usage/summary?from=2026-11-01&to=2026-11-30`;
    const anonymous = usageSummarySchema.parse((await h.send(ADA, "GET", path)).json);
    expect(anonymous).toMatchObject({ scope: "org", memberView: "anonymous", totals: { runs: 1 }, byMember: [] });
    const named = await h.send(ADA, "PATCH", `/v1/orgs/${orgId}/policy`, { rules: [], approvalWebhook: null, usageMemberView: "named" });
    expect(named.status).toBe(200);
    const forAda = usageSummarySchema.parse((await h.send(ADA, "GET", path)).json);
    expect(forAda).toMatchObject({ scope: "org", memberView: "named", totals: { runs: 1 }, byMember: [{ userId: BOB.userId, name: "Bob" }] });
    const forBob = usageSummarySchema.parse((await h.send(BOB, "GET", path)).json);
    expect(forBob.scope).toBe("self");

    const badRange = await h.send(ADA, "GET", `/v1/orgs/${orgId}/usage/summary?from=2026-12-01&to=2026-11-01`);
    expect(badRange.status).toBe(400);
    expect((await h.send(ADA, "GET", `/v1/orgs/${orgId}/usage/summary`)).status).toBe(400);
  });

  it("runs a full two-account end-to-end smoke flow across orgs, library, approvals, and shared threads", async () => {
    const h = createHttpHarness();
    // 1. Invite & join
    const orgId = await acmeWithBob(h);

    // 2. Publish & install a library bot
    const published = publishLibraryItemResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/library`, {
      kind: "bot",
      name: "Triage Bot",
      requirements: { connectors: [] },
      definition: { name: "Triage Bot", instructions: "Help triage." }
    })).json);
    const body = libraryVersionBodyResponseSchema.parse(
      (await h.send(BOB, "GET", `/v1/orgs/${orgId}/library/${published.item.id}/versions/1`)).json
    );
    expect(body.version.version).toBe(1);
    const installed = recordInstallResponseSchema.parse(
      (await h.send(BOB, "POST", `/v1/orgs/${orgId}/library/${published.item.id}/installs`, { version: 1 })).json
    );
    expect(installed.item.installedVersion).toBe(1);

    // 3. Approval with edits
    const createdApproval = approvalEnvelopeSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/approvals`, {
      title: "Ship release notes?",
      message: "Draft notes v1",
      approver: { kind: "user", userId: BOB.userId },
      source: { kind: "workflow", workflowName: "Release", runId: "run_1", stageId: "approve" },
      expiresInHours: 24
    })).json);
    const approved = approvalEnvelopeSchema.parse((await h.send(BOB, "POST", `/v1/orgs/${orgId}/approvals/${createdApproval.approval.id}/respond`, {
      decision: "approved",
      comment: "Tightened wording",
      editedMessage: "Draft notes v2"
    })).json);
    expect(approved.approval.status).toBe("approved");
    expect(approved.approval.response?.editedMessage).toBe("Draft notes v2");

    // 4. Share a thread with @Bob, verify /thread handoff page, Bob reads & replies, Ada continues & unshares
    const shared = sharedThreadDetailResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/threads`, {
      title: "Keep v1 webhook?",
      botName: "Nora",
      participantUserIds: [BOB.userId],
      initialMessages: [
        { clientMsgId: "local:m1", authorKind: "user", body: "Should we drop v1?", mentions: [] },
        { clientMsgId: "local:m2", authorKind: "assistant", authorName: "Nora", body: "Acme still calls v1.", mentions: [] },
        { clientMsgId: "human:m3", authorKind: "user", body: "@Bob can you confirm?", mentions: [BOB.userId] }
      ]
    })).json);
    const threadId = shared.thread.id;

    // Public zero-leak handoff page
    const handoff = await h.handle(new Request(`${SERVER_ORIGIN}/thread/${orgId}/${threadId}`));
    expect(handoff.status).toBe(200);
    const html = await handoff.text();
    expect(html).toContain(`nora://thread/${orgId}/${threadId}`);
    expect(html).not.toContain("Keep v1 webhook?");

    // Bob sees unread @mention, reads full history, and posts human reply
    const bobList = listSharedThreadsResponseSchema.parse((await h.send(BOB, "GET", `/v1/orgs/${orgId}/threads`)).json);
    expect(bobList.threads).toHaveLength(1);
    expect(bobList.threads[0]?.hasUnreadMention).toBe(true);
    const bobRead = sharedThreadDetailResponseSchema.parse((await h.send(BOB, "GET", `/v1/orgs/${orgId}/threads/${threadId}`)).json);
    expect(bobRead.messages).toHaveLength(3);
    const bobReply = postSharedThreadMessagesResponseSchema.parse((await h.send(BOB, "POST", `/v1/orgs/${orgId}/threads/${threadId}/messages`, {
      messages: [{ clientMsgId: "reply:b1", authorKind: "user", body: "Keep v1 until Q2.", mentions: [ADA.userId] }]
    })).json);
    expect(bobReply.messages[0]?.seq).toBe(4);

    // Ada catches up via afterSeq, marks read, mirrors a continued AI turn, then stops sharing
    const adaDelta = sharedThreadDetailResponseSchema.parse(
      (await h.send(ADA, "GET", `/v1/orgs/${orgId}/threads/${threadId}?afterSeq=3`)).json
    );
    expect(adaDelta.messages.map((m) => m.body)).toEqual(["Keep v1 until Q2."]);
    expect(markSharedThreadReadResponseSchema.parse(
      (await h.send(ADA, "POST", `/v1/orgs/${orgId}/threads/${threadId}/read`, { lastReadSeq: 4 })).json
    ).lastReadSeq).toBe(4);
    const continued = postSharedThreadMessagesResponseSchema.parse((await h.send(ADA, "POST", `/v1/orgs/${orgId}/threads/${threadId}/messages`, {
      messages: [{ clientMsgId: "local:m5", authorKind: "assistant", authorName: "Nora", body: "Updated plan to keep v1 until Q2.", mentions: [] }]
    })).json);
    expect(continued.thread.latestSeq).toBe(5);

    const deleted = deleteSharedThreadResponseSchema.parse((await h.send(ADA, "DELETE", `/v1/orgs/${orgId}/threads/${threadId}`)).json);
    expect(deleted).toEqual({ deleted: true, threadId });
    expect((await h.send(BOB, "GET", `/v1/orgs/${orgId}/threads/${threadId}`)).status).toBe(404);
  });
});
