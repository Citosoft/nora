import type { Conversation, ConversationEvent, ConversationRun, ToolActivity } from "@shared/types/conversation/contracts.types";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";

export const SERVER = "https://teams.withnora.run";
export const ORG_ID = "org_1234567890abcdef";

export function usageConversation(extra: Partial<Conversation> = {}): Conversation {
  return { id: "conv-1", title: "Draft the Q4 customer update", parentId: null, nativeConversationId: null,
    workspace: { environmentId: "local", projectId: "w", checkoutId: "c", path: "/w", branch: "main", access: "write" },
    provider: { kind: "claude", instanceId: "claude", model: "opus", reasoning: "high", permissionPolicy: "default" },
    role: null, archivedAt: null, createdAt: "2026-12-11T09:00:00.000Z", updatedAt: "2026-12-11T09:00:00.000Z", queuePaused: false, ...extra };
}

export function usageRun(state: ConversationRun["state"], extra: Partial<ConversationRun> = {}): ConversationRun {
  return { id: "run-1", conversationId: "conv-1", instruction: "secret instruction text", state, attemptId: "a1", nativeTurnId: null,
    createdAt: "2026-12-11T10:00:00.000Z", startedAt: "2026-12-11T10:00:00.000Z", updatedAt: "2026-12-11T10:02:00.000Z",
    failure: null, usage: null, review: "pending", ...extra };
}

export function toolItem(id: string, label: string, category: NonNullable<ToolActivity["details"]>["category"],
  extra: Partial<ToolActivity> = {}): ToolActivity {
  return { kind: "tool", id, runId: "run-1", createdAt: "2026-12-11T10:01:00.000Z", label, output: "private output", state: "completed",
    details: { category, input: "{\"to\":\"ceo@example.com\"}" }, ...extra };
}

let cursor = 0;
export function event(payload: ConversationEvent["payload"]): ConversationEvent {
  cursor += 1;
  return { schemaVersion: 1, cursor, id: `event-${cursor}`, conversationId: "conv-1", at: "2026-12-11T10:00:00.000Z", payload };
}

export function orgView(withOrg = true): OrganizationView {
  const orgs = withOrg ? [{ id: ORG_ID, name: "Acme Corp", role: "member" as const, joinedAt: "2026-12-01T00:00:00.000Z" }] : [];
  return { signedIn: true, pendingInvite: null, activeOrg: withOrg ? { server: SERVER, orgId: ORG_ID } : null,
    servers: [{ origin: SERVER, name: "Nora Cloud", isNoraCloud: true, hasWebAdmin: true, status: "ready", error: null, orgs }] };
}
