import type { OrganizationService } from "./service.types";
import type { LoopOrgApprovalsPort } from "./approvals.types";
import type { ConnectorCaller, StoredConnector } from "@main/types/connectors/connectors.types";
import type { OrganizationEvent, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { OrgPolicyRule } from "@shared/types/org-server/policies.types";

export interface ConnectorPolicyCheckInput {
  readonly connector: Pick<StoredConnector, "id" | "name" | "serverName" | "url">;
  readonly toolName: string;
  readonly args: Readonly<Record<string, unknown>>;
  readonly caller: ConnectorCaller;
  readonly signal: AbortSignal;
}

export type ConnectorPolicyVerdict =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly message: string };

/** Narrow port connector runtimes call before forwarding a `tools/call` to an upstream MCP server. */
export interface ConnectorPolicyGate {
  checkToolCall(input: ConnectorPolicyCheckInput): Promise<ConnectorPolicyVerdict>;
}

export interface OrgPolicyEnforcerOptions {
  organizations: () => Pick<OrganizationService, "view" | "run"> | null;
  approvals: LoopOrgApprovalsPort;
}

export interface OrgPolicyEnforcer extends ConnectorPolicyGate {
  rules(): readonly OrgPolicyRule[];
  onOrganizationsChanged(view: OrganizationView): void;
  onOrganizationEvent(event: OrganizationEvent): void;
  refresh(): void;
  dispose(): void;
}
