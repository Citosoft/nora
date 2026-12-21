import { galleryEntryForUrl } from "@shared/connectors/gallery";
import { activeOrgFromView } from "./activeOrg";
import type { ActiveOrgRef } from "@main/types/org-server/activeOrg.types";
import { ORG_LIMITS } from "@shared/org-server/constants";
import { evaluateConnectorPolicy } from "@shared/org-server/policies";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgPolicyRule } from "@shared/types/org-server/policies.types";
import type {
  ConnectorPolicyCheckInput,
  ConnectorPolicyVerdict,
  OrgPolicyEnforcer,
  OrgPolicyEnforcerOptions
} from "@main/types/org-server/policy.types";

const MAX_ARGS_PREVIEW_CHARS = 3_500;
const POLICY_APPROVAL_EXPIRY_HOURS = 24;



function formatArgsPreview(args: Readonly<Record<string, unknown>>): string {
  const keys = Object.keys(args);
  if (keys.length === 0) return "";
  try {
    const raw = JSON.stringify(args, null, 2);
    const trimmed = raw.length > MAX_ARGS_PREVIEW_CHARS ? `${raw.slice(0, MAX_ARGS_PREVIEW_CHARS)}\n…` : raw;
    return `\`\`\`json\n${trimmed}\n\`\`\``;
  } catch {
    return "";
  }
}

/**
 * Caches the active organisation's connector governance policy and enforces it across Nora's connector gateway
 * and direct tool client: blocking forbidden calls and routing `require-approval` calls to org approvers.
 */
export function createOrgPolicyEnforcer(options: OrgPolicyEnforcerOptions): OrgPolicyEnforcer {
  let currentOrg: ActiveOrgRef | null = null;
  let cachedRules: OrgPolicyRule[] = [];
  let generation = 0;
  let disposed = false;

  const refresh = (): void => {
    if (disposed) return;
    const service = options.organizations();
    const target = currentOrg ?? activeOrgFromView(service?.view() ?? null);
    currentOrg = target;
    const gen = ++generation;
    if (!service || !target) {
      cachedRules = [];
      return;
    }
    void service.run(target.server, { kind: "get-policy", orgId: target.orgId }).then((outcome) => {
      if (disposed || gen !== generation) return;
      if (outcome.ok && "policy" in outcome.value) {
        cachedRules = [...outcome.value.policy.rules];
      }
    }).catch(() => undefined);
  };

  return {
    rules: () => cachedRules,
    onOrganizationsChanged(view: OrganizationView) {
      currentOrg = activeOrgFromView(view);
      refresh();
    },
    onOrganizationEvent(event: OrganizationEvent) {
      if (!currentOrg || currentOrg.server !== event.server || currentOrg.orgId !== event.orgId) return;
      if (event.event.type === "policy-changed" || event.event.type === "org-changed") {
        refresh();
      }
    },
    refresh,
    async checkToolCall(input: ConnectorPolicyCheckInput): Promise<ConnectorPolicyVerdict> {
      if (disposed || cachedRules.length === 0 || !currentOrg) return { allowed: true };
      const galleryId = galleryEntryForUrl(input.connector.url)?.id ?? null;
      const evaluation = evaluateConnectorPolicy(cachedRules, {
        connectorGalleryId: galleryId,
        connectorName: input.connector.name,
        serverName: input.connector.serverName,
        toolName: input.toolName
      });
      if (evaluation.action === "allow" || !evaluation.rule) return { allowed: true };

      const orgName = currentOrg.orgName;
      const reason = evaluation.rule.reason?.trim();
      if (evaluation.action === "block") {
        return {
          allowed: false,
          message: reason
            ? `Blocked by ${orgName} policy: ${reason}`
            : `Blocked by ${orgName} policy (${input.connector.name} · ${input.toolName}).`
        };
      }

      const argsBlock = formatArgsPreview(input.args);
      const messageParts = [
        reason ? `**Policy:** ${reason}` : `Organisation policy requires approval before running **${input.toolName}** on **${input.connector.name}**.`,
        argsBlock ? `### Proposed parameters\n\n${argsBlock}` : ""
      ].filter(Boolean);

      let created;
      try {
        created = await options.approvals.requestApproval({
          title: `${input.connector.name}: ${input.toolName}`.slice(0, ORG_LIMITS.approvalTitleMaxLength),
          message: messageParts.join("\n\n").slice(0, ORG_LIMITS.approvalMessageMaxLength),
          approver: evaluation.rule.approver ?? { kind: "role", role: "admin" },
          source: {
            kind: "connector-policy",
            connectorName: input.connector.name.slice(0, 120),
            toolName: input.toolName.slice(0, 160),
            ...(input.caller.kind === "conversation" ? { conversationId: input.caller.conversationId.slice(0, 200) } : {})
          },
          expiresInHours: POLICY_APPROVAL_EXPIRY_HOURS
        });
      } catch (error) {
        return {
          allowed: false,
          message: error instanceof Error ? error.message : `Could not request approval in ${orgName}.`
        };
      }

      const onAbort = (): void => {
        void options.approvals.cancelApproval(created.server, created.orgId, created.approval.id);
      };
      input.signal.addEventListener("abort", onAbort, { once: true });
      try {
        const settled = await options.approvals.waitForApproval(created.server, created.orgId, created.approval.id, input.signal);
        if (settled.status === "approved") return { allowed: true };
        const comment = settled.response?.comment.trim();
        if (settled.status === "rejected") {
          return {
            allowed: false,
            message: comment
              ? `Rejected by ${orgName} approver: ${comment}`
              : `Rejected by ${orgName} approver.`
          };
        }
        if (settled.status === "expired") {
          return { allowed: false, message: `Approval in ${orgName} expired without a response.` };
        }
        return { allowed: false, message: `Approval in ${orgName} was cancelled.` };
      } catch {
        return { allowed: false, message: `Approval request in ${orgName} was cancelled.` };
      } finally {
        input.signal.removeEventListener("abort", onAbort);
      }
    },
    dispose() {
      disposed = true;
      cachedRules = [];
    }
  };
}
