import { DEFAULT_USAGE_MEMBER_VIEW, orgApprovalWebhookSchema, orgPolicyRuleSchema, usageMemberViewSchema } from "@shared/org-server/policies";
import { roleAllows } from "@shared/org-server/roles";
import type { OrgApprovalWebhook, OrgPolicyConfig, UpdateOrgPolicyRequest, UsageMemberView } from "@shared/types/org-server/policies.types";
import { z } from "zod";
import { appendActivity } from "./activity";
import { nowIso, type OrgContext } from "./context";
import { requireMember, requirePermission } from "./members";
import { jsonColumn, text } from "./rows";
import type { Actor } from "../types/core.types";

const rulesArraySchema = z.array(orgPolicyRuleSchema);

function readStoredPolicy(context: OrgContext): OrgPolicyConfig {
  const row = context.db.all("SELECT rules_json, webhook_json, usage_member_view, updated_at FROM org_policy WHERE singleton = 1")[0];
  if (row === undefined) {
    return { rules: [], approvalWebhook: null, usageMemberView: DEFAULT_USAGE_MEMBER_VIEW, updatedAt: null };
  }
  const webhookJson = row["webhook_json"];
  return {
    rules: jsonColumn(row, "rules_json", rulesArraySchema),
    approvalWebhook: typeof webhookJson === "string" ? jsonColumn(row, "webhook_json", orgApprovalWebhookSchema) : null,
    usageMemberView: parseUsageMemberView(row["usage_member_view"]),
    updatedAt: text(row, "updated_at")
  };
}

/** Null (rows written before the column existed) and anything unrecognised fall back to the default. */
function parseUsageMemberView(value: unknown): UsageMemberView {
  const parsed = usageMemberViewSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_USAGE_MEMBER_VIEW;
}

/**
 * Reads the org's connector governance policy. Every member sees the active rules and the usage member view so
 * behaviour is transparent ("glass box"), while the webhook URL (which often carries a Slack/Teams channel secret) is
 * only returned to members with `policy.manage`.
 */
export function getOrgPolicy(context: OrgContext, actor: Actor): OrgPolicyConfig {
  const { member } = requireMember(context, actor);
  const stored = readStoredPolicy(context);
  return {
    rules: stored.rules,
    approvalWebhook: roleAllows(member.role, "policy.manage") ? stored.approvalWebhook : null,
    usageMemberView: stored.usageMemberView,
    updatedAt: stored.updatedAt
  };
}

export function updateOrgPolicy(context: OrgContext, actor: Actor, input: UpdateOrgPolicyRequest): OrgPolicyConfig {
  requirePermission(context, actor, "policy.manage");
  const updatedAt = nowIso(context);
  const webhookJson = input.approvalWebhook ? JSON.stringify(input.approvalWebhook) : null;
  // An absent usageMemberView keeps the stored choice: COALESCE preserves it on update, and a first insert stores null,
  // which reads as the default.
  context.db.run(
    `INSERT INTO org_policy (singleton, rules_json, webhook_json, usage_member_view, updated_at, updated_by)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(singleton) DO UPDATE SET
       rules_json = excluded.rules_json,
       webhook_json = excluded.webhook_json,
       usage_member_view = COALESCE(excluded.usage_member_view, org_policy.usage_member_view),
       updated_at = excluded.updated_at,
       updated_by = excluded.updated_by`,
    JSON.stringify(input.rules),
    webhookJson,
    input.usageMemberView ?? null,
    updatedAt,
    actor.userId
  );
  appendActivity(context, actor.userId, { kind: "policy.updated", ruleCount: input.rules.length });
  context.effects.events.push({ type: "policy-changed" });
  return readStoredPolicy(context);
}

/** Internal helper for outgoing approval webhook dispatch (never returned to non-admin callers). */
export function readEnabledApprovalWebhook(context: OrgContext): OrgApprovalWebhook | null {
  const stored = readStoredPolicy(context);
  if (!stored.approvalWebhook?.enabled) return null;
  return stored.approvalWebhook;
}

/** Internal helper for usage summaries: whether org-scope summaries may name members. */
export function readUsageMemberView(context: OrgContext): UsageMemberView {
  return readStoredPolicy(context).usageMemberView;
}
