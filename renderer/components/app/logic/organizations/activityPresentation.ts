import type { ActivityEvent } from "@shared/types/org-server/activity.types";
import type { LibraryKind } from "@shared/types/org-server/library.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { PresentedActivityEvent } from "@/components/app/types/organizations.types";
import { resolveMemberName, roleLabel } from "./orgSelection";

const LIBRARY_KIND_NOUN: Readonly<Record<LibraryKind, string>> = {
  bot: "bot",
  workflow: "workflow",
  app: "app"
};

export function libraryKindLabel(kind: LibraryKind): string {
  switch (kind) {
    case "bot": return "Bot";
    case "workflow": return "Workflow";
    case "app": return "App";
  }
}

export function presentActivityEvent(event: ActivityEvent, members: readonly OrgMember[]): PresentedActivityEvent {
  const actor = resolveMemberName(event.actorId, members);
  const { payload } = event;
  switch (payload.kind) {
    case "org.created":
      return { seq: event.seq, at: event.at, category: "org", summary: `${actor} created ${payload.name}`, detail: null };
    case "org.renamed":
      return { seq: event.seq, at: event.at, category: "org", summary: `${actor} renamed the organisation to ${payload.name}`, detail: null };
    case "member.joined": {
      const target = resolveMemberName(payload.userId, members);
      return { seq: event.seq, at: event.at, category: "member", summary: `${target} joined as ${roleLabel(payload.role)}`, detail: null };
    }
    case "member.role-changed": {
      const target = resolveMemberName(payload.userId, members);
      return { seq: event.seq, at: event.at, category: "member", summary: `${actor} changed ${target}'s role to ${roleLabel(payload.role)}`, detail: null };
    }
    case "member.removed": {
      const target = resolveMemberName(payload.userId, members);
      return { seq: event.seq, at: event.at, category: "member", summary: `${actor} removed ${target}`, detail: null };
    }
    case "member.left": {
      const target = resolveMemberName(payload.userId, members);
      return { seq: event.seq, at: event.at, category: "member", summary: `${target} left the organisation`, detail: null };
    }
    case "invite.created":
      return { seq: event.seq, at: event.at, category: "invite", summary: `${actor} created a ${roleLabel(payload.role)} invite`, detail: null };
    case "invite.revoked":
      return { seq: event.seq, at: event.at, category: "invite", summary: `${actor} revoked an invite`, detail: null };
    case "library.published":
      return {
        seq: event.seq,
        at: event.at,
        category: "library",
        summary: `${actor} published ${LIBRARY_KIND_NOUN[payload.itemKind]} "${payload.name}"`,
        detail: `v${payload.version}`
      };
    case "library.installed":
      return {
        seq: event.seq,
        at: event.at,
        category: "library",
        summary: `${actor} installed ${LIBRARY_KIND_NOUN[payload.itemKind]} "${payload.name}"`,
        detail: `v${payload.version}`
      };
    case "library.removed":
      return {
        seq: event.seq,
        at: event.at,
        category: "library",
        summary: `${actor} removed ${LIBRARY_KIND_NOUN[payload.itemKind]} "${payload.name}" from the library`,
        detail: null
      };
    case "approval.requested":
      return { seq: event.seq, at: event.at, category: "approval", summary: `${actor} requested approval: ${payload.title}`, detail: null };
    case "approval.responded":
      return {
        seq: event.seq,
        at: event.at,
        category: "approval",
        summary: `${actor} ${payload.decision === "approved" ? "approved" : "rejected"} "${payload.title}"`,
        detail: null
      };
    case "approval.expired":
      return { seq: event.seq, at: event.at, category: "approval", summary: `Approval "${payload.title}" expired`, detail: null };
    case "approval.cancelled":
      return { seq: event.seq, at: event.at, category: "approval", summary: `${actor} cancelled approval "${payload.title}"`, detail: null };
    case "policy.updated":
      return {
        seq: event.seq,
        at: event.at,
        category: "org",
        summary: `${actor} updated governance policies`,
        detail: `${payload.ruleCount} ${payload.ruleCount === 1 ? "rule" : "rules"}`
      };
  }
}

/** Merges activity events newest-first, deduplicating by sequence number. */
export function mergeActivityEvents(existing: readonly ActivityEvent[], incoming: readonly ActivityEvent[]): ActivityEvent[] {
  const bySeq = new Map<number, ActivityEvent>();
  for (const event of existing) bySeq.set(event.seq, event);
  for (const event of incoming) bySeq.set(event.seq, event);
  return [...bySeq.values()].sort((a, b) => b.seq - a.seq);
}
