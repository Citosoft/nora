import { z } from "zod";
import { approverSchema } from "./approvals";
import { ORG_LIMITS } from "./constants";
import type { ConnectorPolicyEvaluation, ConnectorPolicyTarget, OrgPolicyAction, OrgPolicyRule } from "@shared/types/org-server/policies.types";

/**
 * Organisation-level connector governance policies and outgoing approval notification webhooks.
 * Policies evaluate with most-restrictive-wins (`block` > `require-approval` > `allow`) and safe wildcard matching.
 */
export const ORG_POLICY_ACTIONS = ["allow", "require-approval", "block"] as const;
export const orgPolicyActionSchema = z.enum(ORG_POLICY_ACTIONS);

const ruleIdSchema = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/, "Invalid policy rule ID");

export const orgPolicyRuleSchema = z.object({
  id: ruleIdSchema,
  /** Connector gallery id (e.g. "gmail", "linear"), connector server name, or "*" for any connector. */
  connector: z.string().trim().min(1).max(ORG_LIMITS.policyPatternMaxLength),
  /** Tool name or `*` wildcard glob (e.g. "send_*", "*delete*", "*"). */
  toolPattern: z.string().trim().min(1).max(ORG_LIMITS.policyPatternMaxLength),
  action: orgPolicyActionSchema,
  approver: approverSchema.optional(),
  reason: z.string().trim().max(ORG_LIMITS.policyReasonMaxLength).optional()
}).strict();

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!lower || lower === "localhost" || lower.endsWith(".localhost") || lower.endsWith(".local") || lower.endsWith(".internal")) {
    return true;
  }
  // Reject IPv6 literals and bare IPv4 private/loopback/link-local/metadata ranges.
  if (lower.includes(":")) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return !lower.includes(".");
}

export function isSafeWebhookUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return !isPrivateOrLocalHost(parsed.hostname);
  } catch {
    return false;
  }
}

export const orgApprovalWebhookSchema = z.object({
  url: z.string().trim().min(1).max(ORG_LIMITS.webhookUrlMaxLength).refine(isSafeWebhookUrl, "Webhook URL must be a public https:// URL"),
  enabled: z.boolean()
}).strict();

/**
 * Whether org-wide usage summaries name each member (`named`) or show only team totals (`anonymous`). Every member
 * can read it, so people always know which applies to them; members always see their own usage either way.
 */
export const USAGE_MEMBER_VIEWS = ["anonymous", "named"] as const;
export const usageMemberViewSchema = z.enum(USAGE_MEMBER_VIEWS);
/** Orgs start anonymous until an admin chooses to name members. */
export const DEFAULT_USAGE_MEMBER_VIEW = "anonymous";

export const orgPolicyConfigSchema = z.object({
  rules: z.array(orgPolicyRuleSchema).max(ORG_LIMITS.policyMaxRules),
  approvalWebhook: orgApprovalWebhookSchema.nullable(),
  usageMemberView: usageMemberViewSchema,
  updatedAt: z.string().datetime().nullable()
}).strict();

export const updateOrgPolicyRequestSchema = z.object({
  rules: z.array(orgPolicyRuleSchema).max(ORG_LIMITS.policyMaxRules),
  approvalWebhook: orgApprovalWebhookSchema.nullable(),
  /** Absent keeps the current choice. */
  usageMemberView: usageMemberViewSchema.optional()
}).strict();

export const orgPolicyEnvelopeSchema = z.object({
  policy: orgPolicyConfigSchema
}).strict();

/** Linear-time wildcard matcher (`*` matches any sequence of characters, case-insensitive). */
export function matchesWildcardPattern(pattern: string, value: string): boolean {
  const p = pattern.trim().toLowerCase();
  const v = value.trim().toLowerCase();
  if (!p) return false;
  if (p === "*") return true;
  const parts = p.split("*");
  if (parts.length === 1) return v === p;

  let cursor = 0;
  const first = parts[0] ?? "";
  if (first && !v.startsWith(first)) return false;
  cursor = first.length;

  for (let i = 1; i < parts.length - 1; i += 1) {
    const part = parts[i] ?? "";
    if (!part) continue;
    const found = v.indexOf(part, cursor);
    if (found < 0) return false;
    cursor = found + part.length;
  }

  const last = parts[parts.length - 1] ?? "";
  if (last) {
    return v.length - last.length >= cursor && v.endsWith(last);
  }
  return true;
}

function connectorMatches(ruleConnector: string, target: ConnectorPolicyTarget): boolean {
  const candidates = [target.connectorGalleryId ?? "", target.serverName, target.connectorName].filter(Boolean);
  return candidates.some((candidate) => matchesWildcardPattern(ruleConnector, candidate));
}

const ACTION_PRECEDENCE: Readonly<Record<OrgPolicyAction, number>> = {
  allow: 1,
  "require-approval": 2,
  block: 3
};

/** Evaluates all org connector policy rules against a tool call. Most restrictive match wins (`block` > `require-approval` > `allow`). */
export function evaluateConnectorPolicy(rules: readonly OrgPolicyRule[], target: ConnectorPolicyTarget): ConnectorPolicyEvaluation {
  let matched: OrgPolicyRule | null = null;
  for (const rule of rules) {
    if (!connectorMatches(rule.connector, target)) continue;
    if (!matchesWildcardPattern(rule.toolPattern, target.toolName)) continue;
    if (!matched || ACTION_PRECEDENCE[rule.action] > ACTION_PRECEDENCE[matched.action]) {
      matched = rule;
    }
  }
  return matched ? { action: matched.action, rule: matched } : { action: "allow", rule: null };
}
