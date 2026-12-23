import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createOrgPolicyEnforcer } from "@main/org-server/policy";
import type { LoopOrgApprovalsPort } from "@main/types/org-server/approvals.types";
import type { OrganizationRunResult, OrganizationService } from "@main/types/org-server/service.types";
import type { Approval } from "@shared/types/org-server/approvals.types";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgPolicyRule } from "@shared/types/org-server/policies.types";

const SERVER = "https://teams.withnora.run";
const ORG_ID = "org_1234567890abcdef";
const CREATED_AT = "2026-12-11T10:00:00.000Z";

function makeView(): OrganizationView {
  return {
    signedIn: true,
    servers: [{
      origin: SERVER,
      name: "Nora Cloud",
      isNoraCloud: true, hasWebAdmin: true,
      status: "ready",
      error: null,
      orgs: [{ id: ORG_ID, name: "Acme Corp", role: "member", joinedAt: CREATED_AT }]
    }],
    activeOrg: { server: SERVER, orgId: ORG_ID },
    pendingInvite: null
  };
}

describe("org policy enforcer", () => {
  it("blocks forbidden tools, routes approval-gated tools through org approvals, and refreshes on live policy events", async () => {
    let rules: OrgPolicyRule[] = [
      { id: "r_block", connector: "*", toolPattern: "*delete*", action: "block", reason: "Destructive actions are disabled." },
      { id: "r_email", connector: "gmail", toolPattern: "*send*", action: "require-approval", approver: { kind: "role", role: "admin" }, reason: "External emails need approval." }
    ];
    let nextDecision: Approval["status"] = "approved";
    const cancelled: string[] = [];

    const service: Pick<OrganizationService, "view" | "run"> = {
      view: () => makeView(),
      run: async (_server, action): Promise<OrganizationRunResult> => {
        if (action.kind === "get-policy") {
          return { ok: true, value: { policy: { rules, approvalWebhook: null, usageMemberView: "anonymous", updatedAt: CREATED_AT } } };
        }
        return { ok: false, code: "not-found", message: "Unexpected" };
      }
    };

    const requestedSources: unknown[] = [];
    const approvals: LoopOrgApprovalsPort = {
      async requestApproval(input) {
        requestedSources.push(input.source);
        return {
          server: SERVER,
          orgId: ORG_ID,
          orgName: "Acme Corp",
          approval: {
            id: "apr_policy1234567890",
            title: input.title,
            message: input.message,
            requestedBy: "user_alice",
            approver: input.approver,
            source: input.source,
            attachments: [],
            status: "pending",
            createdAt: CREATED_AT,
            expiresAt: "2026-12-12T10:00:00.000Z",
            response: null
          }
        };
      },
      async waitForApproval(_server, _orgId, approvalId) {
        return {
          id: approvalId,
          title: "Gmail: send_email",
          message: "",
          requestedBy: "user_alice",
          approver: { kind: "role", role: "admin" },
          source: { kind: "connector-policy", connectorName: "Gmail", toolName: "send_email" },
          attachments: [],
          status: nextDecision,
          createdAt: CREATED_AT,
          expiresAt: "2026-12-12T10:00:00.000Z",
          response: nextDecision === "approved" || nextDecision === "rejected"
            ? { decision: nextDecision, comment: nextDecision === "rejected" ? "Wrong recipient" : "OK", respondedBy: "user_bob", respondedAt: CREATED_AT }
            : null
        };
      },
      async cancelApproval(_server, _orgId, approvalId) { cancelled.push(approvalId); }
    };

    const enforcer = createOrgPolicyEnforcer({ organizations: () => service, approvals });
    enforcer.onOrganizationsChanged(makeView());
    await new Promise<void>((resolve) => setTimeout(resolve, 20));

    const gmail = { id: "c1", name: "Gmail", serverName: "gmail", url: "https://gmail.mcp.claude.com/mcp" };
    const signal = new AbortController().signal;
    const caller = { kind: "conversation", conversationId: "conv-1" } as const;

    // Unmatched tool is allowed immediately.
    assert.deepEqual(await enforcer.checkToolCall({ connector: gmail, toolName: "list_messages", args: {}, caller, signal }), { allowed: true });

    // Blocked tool is refused without calling approvals.
    const blocked = await enforcer.checkToolCall({ connector: gmail, toolName: "delete_message", args: { id: "1" }, caller, signal });
    assert.equal(blocked.allowed, false);
    assert.match(blocked.message, /Destructive actions are disabled/);

    // Approval-gated tool succeeds when approved.
    nextDecision = "approved";
    assert.deepEqual(await enforcer.checkToolCall({ connector: gmail, toolName: "send_email", args: { to: "a@b.com" }, caller, signal }), { allowed: true });
    assert.deepEqual(requestedSources[0], { kind: "connector-policy", connectorName: "Gmail", toolName: "send_email", conversationId: "conv-1" },
      "a thread's call names its conversation on the approval");

    // Approval-gated tool fails with reviewer comment when rejected.
    nextDecision = "rejected";
    const rejected = await enforcer.checkToolCall({ connector: gmail, toolName: "send_email", args: { to: "a@b.com" }, caller, signal });
    assert.equal(rejected.allowed, false);
    assert.match(rejected.message, /Wrong recipient/);

    // Live policy-changed event clears rules when admin removes them.
    rules = [];
    enforcer.onOrganizationEvent({ server: SERVER, orgId: ORG_ID, event: { type: "policy-changed" } });
    await new Promise<void>((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(await enforcer.checkToolCall({ connector: gmail, toolName: "delete_message", args: {}, caller, signal }), { allowed: true });
    assert.deepEqual(cancelled, []);
    enforcer.dispose();
  });
});
