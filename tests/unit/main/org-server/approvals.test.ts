import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { createOrgApprovalsCoordinator } from "@main/org-server/approvals";
import type { OrganizationRunResult, OrganizationService } from "@main/types/org-server/service.types";
import type { OrgAction, OrgActionKind } from "@shared/types/org-server/actions.types";
import type { Approval } from "@shared/types/org-server/approvals.types";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";

// The polling timer in waitForApproval is unref'd so it never keeps the app alive; with only that
// pending, Node 22's test runner sees the event loop drain mid-wait and cancels the test.
const keepAlive = setInterval(() => undefined, 60_000);
after(() => clearInterval(keepAlive));

const SERVER = "https://teams.withnora.run";
const ORG_ID = "org_1234567890abcdef";
const APPROVAL_ID = "apr_1234567890abcdef";
const CREATED_AT = "2026-12-11T10:00:00.000Z";
const EXPIRES_AT = "2026-12-14T10:00:00.000Z";

function makeApproval(overrides: Partial<Approval> = {}): Approval {
  return {
    id: APPROVAL_ID,
    title: "Release workflow: Sign-off",
    message: "Review the release checklist.",
    requestedBy: "user_alice",
    approver: { kind: "role", role: "admin" },
    source: { kind: "workflow", workflowName: "Release workflow", runId: "run-1", stageId: "sign-off" },
    attachments: [],
    status: "pending",
    createdAt: CREATED_AT,
    expiresAt: EXPIRES_AT,
    response: null,
    ...overrides
  };
}

function makeView(withOrg = true): OrganizationView {
  return {
    signedIn: true,
    servers: [
      {
        origin: SERVER,
        name: "Nora Cloud",
        isNoraCloud: true, hasWebAdmin: true,
        status: "ready",
        error: null,
        orgs: withOrg ? [{ id: ORG_ID, name: "Acme Corp", role: "admin", joinedAt: CREATED_AT }] : []
      }
    ],
    activeOrg: withOrg ? { server: SERVER, orgId: ORG_ID } : null,
    pendingInvite: null
  };
}

type FakeRunHandler = (server: string, action: OrgAction) => Promise<OrganizationRunResult>;

function fakeService(view: OrganizationView, run: FakeRunHandler): Pick<OrganizationService, "view" | "run"> {
  return {
    view: () => view,
    run
  };
}

describe("org approvals coordinator", () => {
  it("requests an approval against the active organisation and settles via live WebSocket event", async () => {
    const calls: Array<{ server: string; kind: OrgActionKind }> = [];
    const created = makeApproval();
    const service = fakeService(makeView(true), async (server, action) => {
      calls.push({ server, kind: action.kind });
      if (action.kind === "create-approval") return { ok: true, value: { approval: created } };
      if (action.kind === "get-approval") return { ok: true, value: { approval: created } };
      return { ok: false, code: "not-found", message: "Unexpected action" };
    });

    const coordinator = createOrgApprovalsCoordinator({
      organizations: () => service,
      onInboxChanged: () => {},
      pollIntervalMs: 60_000
    });

    const handle = await coordinator.requestApproval({
      title: "Release workflow: Sign-off",
      message: "Check changelog",
      approver: { kind: "role", role: "admin" },
      source: { kind: "workflow", workflowName: "Release workflow", runId: "run-1", stageId: "sign-off" },
      expiresInHours: 48
    });
    assert.equal(handle.orgId, ORG_ID);
    assert.equal(handle.orgName, "Acme Corp");
    assert.equal(handle.approval.id, APPROVAL_ID);

    const controller = new AbortController();
    const waiting = coordinator.waitForApproval(SERVER, ORG_ID, APPROVAL_ID, controller.signal);

    const approved = makeApproval({
      status: "approved",
      response: { decision: "approved", comment: "Looks great", respondedBy: "user_bob", respondedAt: "2026-12-11T10:05:00.000Z" }
    });
    coordinator.onOrganizationEvent({
      server: SERVER,
      orgId: ORG_ID,
      event: { type: "approval", approval: approved }
    });

    const settled = await waiting;
    assert.equal(settled.status, "approved");
    assert.equal(settled.response?.comment, "Looks great");
    assert.equal(calls[0]?.kind, "create-approval");
    coordinator.dispose();
  });

  it("refuses to request an approval when the user is not in an organisation", async () => {
    const service = fakeService(makeView(false), async () => ({ ok: false, code: "not-found", message: "none" }));
    const coordinator = createOrgApprovalsCoordinator({
      organizations: () => service,
      onInboxChanged: () => {}
    });
    await assert.rejects(
      coordinator.requestApproval({
        title: "Sign-off",
        message: "Please approve",
        approver: { kind: "role", role: "admin" },
        source: { kind: "workflow", workflowName: "Release", runId: "r1", stageId: "s1" }
      }),
      /Join or create an organisation/
    );
    coordinator.dispose();
  });

  it("settles via polling fallback and rejects cleanly when aborted", async () => {
    let polls = 0;
    const service = fakeService(makeView(true), async (_server, action) => {
      if (action.kind === "get-approval") {
        polls += 1;
        const approval = polls >= 2
          ? makeApproval({
            status: "rejected",
            response: { decision: "rejected", comment: "Fix lint", respondedBy: "user_bob", respondedAt: "2026-12-11T10:06:00.000Z" }
          })
          : makeApproval();
        return { ok: true, value: { approval } };
      }
      return { ok: false, code: "not-found", message: "Unexpected" };
    });

    const coordinator = createOrgApprovalsCoordinator({
      organizations: () => service,
      onInboxChanged: () => {},
      pollIntervalMs: 15
    });

    const settled = await coordinator.waitForApproval(SERVER, ORG_ID, APPROVAL_ID, new AbortController().signal);
    assert.equal(settled.status, "rejected");
    assert.equal(settled.response?.comment, "Fix lint");

    const controller = new AbortController();
    const aborted = coordinator.waitForApproval(SERVER, ORG_ID, "apr_other1234567890", controller.signal);
    controller.abort();
    await assert.rejects(aborted, /cancelled/);
    coordinator.dispose();
  });

  it("refreshes pending for-me inbox approvals with member names and deduplicates unchanged refreshes", async () => {
    let inboxChanges = 0;
    let currentList: Approval[] = [makeApproval()];
    const service = fakeService(makeView(true), async (_server, action) => {
      if (action.kind === "list-approvals") {
        return { ok: true, value: { approvals: currentList } };
      }
      if (action.kind === "org-detail") {
        return {
          ok: true,
          value: {
            org: { id: ORG_ID, name: "Acme Corp", createdAt: CREATED_AT, createdBy: "user_alice" },
            you: { userId: "user_bob", role: "admin" },
            members: [
              { userId: "user_alice", name: "Alice Chen", email: "alice@acme.com", role: "builder", joinedAt: CREATED_AT },
              { userId: "user_bob", name: "Bob Smith", email: "bob@acme.com", role: "admin", joinedAt: CREATED_AT }
            ]
          }
        };
      }
      return { ok: false, code: "not-found", message: "Unexpected" };
    });

    const coordinator = createOrgApprovalsCoordinator({
      organizations: () => service,
      onInboxChanged: () => { inboxChanges += 1; }
    });

    coordinator.onOrganizationsChanged(makeView(true));
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    assert.equal(inboxChanges, 1);
    assert.equal(coordinator.inboxApprovals().length, 1);
    assert.equal(coordinator.inboxApprovals()[0]?.requestedBy, "Alice Chen");
    assert.equal(coordinator.inboxApprovals()[0]?.orgName, "Acme Corp");

    // Repeating with the same pending list should not fire a duplicate inbox change.
    coordinator.refresh();
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    assert.equal(inboxChanges, 1);

    // When the approval settles, a live event refreshes and removes it from inboxApprovals.
    currentList = [];
    coordinator.onOrganizationEvent({
      server: SERVER,
      orgId: ORG_ID,
      event: { type: "approval", approval: makeApproval({ status: "approved" }) }
    });
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    assert.equal(inboxChanges, 2);
    assert.deepEqual(coordinator.inboxApprovals(), []);
    coordinator.dispose();
  });

  it("polls active waiters immediately when organisations sign in after restart", async () => {
    let signedIn = false;
    const service = fakeService(makeView(false), async (_server, action) => {
      if (action.kind === "get-approval") {
        if (!signedIn) return { ok: false, code: "unauthenticated", message: "Not signed in yet" };
        return {
          ok: true,
          value: {
            approval: makeApproval({
              status: "approved",
              response: { decision: "approved", comment: "Approved overnight", respondedBy: "user_bob", respondedAt: "2026-12-11T10:05:00.000Z" }
            })
          }
        };
      }
      if (action.kind === "list-approvals") return { ok: true, value: { approvals: [] } };
      if (action.kind === "org-detail") {
        return {
          ok: true,
          value: { org: { id: ORG_ID, name: "Acme Corp", createdAt: CREATED_AT, createdBy: "user_alice" }, you: { userId: "user_bob", role: "admin" }, members: [] }
        };
      }
      return { ok: false, code: "not-found", message: "Unexpected" };
    });

    const coordinator = createOrgApprovalsCoordinator({
      organizations: () => service,
      onInboxChanged: () => {},
      pollIntervalMs: 60_000
    });

    const waiting = coordinator.waitForApproval(SERVER, ORG_ID, APPROVAL_ID, new AbortController().signal);
    await new Promise<void>((resolve) => setTimeout(resolve, 15));

    // Sign-in completes → coordinator polls waiters immediately instead of waiting 60s.
    signedIn = true;
    coordinator.onOrganizationsChanged(makeView(true));
    const settled = await waiting;
    assert.equal(settled.status, "approved");
    assert.equal(settled.response?.comment, "Approved overnight");
    coordinator.dispose();
  });
});
