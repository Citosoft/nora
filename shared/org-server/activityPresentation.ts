import type { ActivityCategory, ActivityEvent, ActivityPayload, PresentedActivityEvent } from "@shared/types/org-server/activity.types";
import type { LibraryKind } from "@shared/types/org-server/library.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import { ACTIVITY_KIND_CATEGORIES } from "./activity";
import { FORMER_MEMBER_NAME, resolveMemberName, roleLabel } from "./memberPresentation";

export const ACTIVITY_CATEGORY_LABELS: Readonly<Record<ActivityCategory, string>> = {
  org: "Organisation",
  member: "Members",
  invite: "Invites",
  library: "Library",
  approval: "Approvals"
};

export function libraryKindLabel(kind: LibraryKind): string {
  switch (kind) {
    case "bot": return "Bot";
    case "workflow": return "Workflow";
    case "app": return "App";
  }
}

/** A name in the middle of a sentence. */
function targetName(userId: string, members: readonly OrgMember[]): string {
  const name = resolveMemberName(userId, members);
  return name === FORMER_MEMBER_NAME ? "a former member" : name;
}

function describe(payload: ActivityPayload, actor: string, members: readonly OrgMember[]): string {
  switch (payload.kind) {
    case "org.created": return `${actor} created ${payload.name}`;
    case "org.renamed": return `${actor} renamed the organisation to ${payload.name}`;
    case "member.joined": return `${resolveMemberName(payload.userId, members)} joined as ${roleLabel(payload.role)}`;
    case "member.role-changed": return `${actor} changed ${targetName(payload.userId, members)}'s role to ${roleLabel(payload.role)}`;
    case "member.removed": return `${actor} removed ${targetName(payload.userId, members)}`;
    case "member.left": return `${resolveMemberName(payload.userId, members)} left the organisation`;
    case "invite.created": return `${actor} created a ${roleLabel(payload.role)} invite`;
    case "invite.revoked": return `${actor} revoked an invite`;
    case "library.published": return `${actor} published ${payload.itemKind} "${payload.name}"`;
    case "library.installed": return `${actor} installed ${payload.itemKind} "${payload.name}"`;
    case "library.removed": return `${actor} removed ${payload.itemKind} "${payload.name}" from the library`;
    case "approval.requested": return `${actor} requested approval: ${payload.title}`;
    case "approval.responded": return `${actor} ${payload.decision === "approved" ? "approved" : "rejected"} "${payload.title}"`;
    case "approval.expired": return `Approval "${payload.title}" expired`;
    case "approval.cancelled": return `${actor} cancelled approval "${payload.title}"`;
    case "policy.updated": return `${actor} updated governance policies`;
  }
}

function eventDetail(payload: ActivityPayload): string | null {
  switch (payload.kind) {
    case "library.published":
    case "library.installed": return `v${payload.version}`;
    case "policy.updated": return `${payload.ruleCount} ${payload.ruleCount === 1 ? "rule" : "rules"}`;
    default: return null;
  }
}

export function presentActivityEvent(event: ActivityEvent, members: readonly OrgMember[]): PresentedActivityEvent {
  const { seq, at, actorId, payload } = event;
  return { seq, at, category: ACTIVITY_KIND_CATEGORIES[payload.kind], summary: describe(payload, resolveMemberName(actorId, members), members), detail: eventDetail(payload) };
}

/** Merges activity events newest-first, deduplicating by sequence number. */
export function mergeActivityEvents(existing: readonly ActivityEvent[], incoming: readonly ActivityEvent[]): ActivityEvent[] {
  const bySeq = new Map<number, ActivityEvent>();
  for (const event of existing) bySeq.set(event.seq, event);
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => b.seq - a.seq);
}
