import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildApprovalAppLink, buildApprovalWebLink, parseApprovalAppLink } from "@shared/org-server/approvalLinks";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { evaluateConnectorPolicy, isSafeWebhookUrl, matchesWildcardPattern } from "@shared/org-server/policies";
import type { OrgPolicyRule } from "@shared/types/org-server/policies.types";

describe("org connector policies", () => {
  it("matches case-insensitive wildcard patterns", () => {
    assert.equal(matchesWildcardPattern("*", "anything"), true);
    assert.equal(matchesWildcardPattern("send_*", "send_email"), true);
    assert.equal(matchesWildcardPattern("send_*", "SEND_DRAFT"), true);
    assert.equal(matchesWildcardPattern("*delete*", "crm_delete_contact"), true);
    assert.equal(matchesWildcardPattern("list_*_items", "list_open_items"), true);
    assert.equal(matchesWildcardPattern("send_*", "read_email"), false);
  });

  it("evaluates rules with most-restrictive-wins precedence", () => {
    const rules: OrgPolicyRule[] = [
      { id: "r1", connector: "*", toolPattern: "*", action: "allow" },
      { id: "r2", connector: "gmail", toolPattern: "*send*", action: "require-approval", approver: { kind: "role", role: "admin" }, reason: "Needs sign-off" },
      { id: "r3", connector: "*", toolPattern: "*delete*", action: "block", reason: "No deletes" }
    ];

    const read = evaluateConnectorPolicy(rules, { connectorGalleryId: "gmail", connectorName: "Gmail", serverName: "gmail", toolName: "list_messages" });
    assert.equal(read.action, "allow");

    const send = evaluateConnectorPolicy(rules, { connectorGalleryId: "gmail", connectorName: "Work Mail", serverName: "work_mail", toolName: "send_message" });
    assert.equal(send.action, "require-approval");
    assert.equal(send.rule?.id, "r2");

    const del = evaluateConnectorPolicy(rules, { connectorGalleryId: "gmail", connectorName: "Work Mail", serverName: "work_mail", toolName: "send_and_delete" });
    assert.equal(del.action, "block");
    assert.equal(del.rule?.id, "r3");
  });

  it("validates public HTTPS webhook URLs and blocks SSRF targets", () => {
    assert.equal(isSafeWebhookUrl("https://hooks.slack.com/services/T1/B2/secret"), true);
    assert.equal(isSafeWebhookUrl("https://acme.webhook.office.com/webhookb2/abc"), true);
    assert.equal(isSafeWebhookUrl("http://hooks.slack.com/services/T1/B2/secret"), false);
    assert.equal(isSafeWebhookUrl("https://localhost/hook"), false);
    assert.equal(isSafeWebhookUrl("https://127.0.0.1/hook"), false);
    assert.equal(isSafeWebhookUrl("https://169.254.169.254/latest/meta-data"), false);
    assert.equal(isSafeWebhookUrl("https://10.0.0.5/hook"), false);
    assert.equal(isSafeWebhookUrl("https://192.168.1.1/hook"), false);
    assert.equal(isSafeWebhookUrl("https://[::1]/hook"), false);
    assert.equal(isSafeWebhookUrl("https://internal.local/hook"), false);
    assert.equal(isSafeWebhookUrl("https://user:pass@hooks.slack.com/x"), false);
  });

  it("builds and parses approval web and app links", () => {
    const cloud = { server: NORA_CLOUD_ORG_SERVER_URL, orgId: "org_1234567890abcdef", approvalId: "apr_1234567890abcdef" };
    assert.equal(buildApprovalWebLink(cloud), `${NORA_CLOUD_ORG_SERVER_URL}/approve/${cloud.orgId}/${cloud.approvalId}`);
    const appLink = buildApprovalAppLink(cloud);
    assert.equal(appLink, `nora://approve/${cloud.orgId}/${cloud.approvalId}`);
    assert.deepEqual(parseApprovalAppLink(appLink), cloud);

    const selfHosted = { server: "https://nora.acme.com", orgId: cloud.orgId, approvalId: cloud.approvalId };
    const selfAppLink = buildApprovalAppLink(selfHosted);
    assert.deepEqual(parseApprovalAppLink(selfAppLink), selfHosted);
    assert.equal(parseApprovalAppLink("nora://approve/bad/id"), null);
  });
});
