import { ORG_LIMITS } from "@shared/org-server/constants";
import { approvalAttachmentSchema, approvalResponseSchema, approvalSourceSchema, approvalStatusSchema, approverSchema } from "@shared/org-server/approvals";
import { z } from "zod";
import { orgRoleRank } from "@shared/org-server/roles";
import { appendActivity } from "./activity";
import { nowIso, type OrgContext } from "./context";
import { requireMember, requirePermission } from "./members";
import { OrgFailure } from "./orgFailure";
import { readEnabledApprovalWebhook } from "./policies";
import { integer, jsonColumn, text } from "./rows";
import type { Approval, ApprovalListScope, Approver, CreateApprovalRequest, RespondApprovalRequest } from "@shared/types/org-server/approvals.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { Actor, SqlRow } from "../types/core.types";

const attachmentsArraySchema = z.array(approvalAttachmentSchema).max(ORG_LIMITS.approvalMaxAttachments);

function toApproval(row: SqlRow): Approval {
  const responseJson = row["response_json"];
  const attachmentsJson = row["attachments_json"];
  return {
    id: text(row, "id"),
    title: text(row, "title"),
    message: text(row, "message"),
    requestedBy: text(row, "requested_by"),
    approver: jsonColumn(row, "approver_json", approverSchema),
    source: jsonColumn(row, "source_json", approvalSourceSchema),
    attachments: typeof attachmentsJson === "string" ? jsonColumn(row, "attachments_json", attachmentsArraySchema) : [],
    status: approvalStatusSchema.parse(text(row, "status")),
    createdAt: text(row, "created_at"),
    expiresAt: text(row, "expires_at"),
    response: responseJson === null ? null : jsonColumn(row, "response_json", approvalResponseSchema)
  };
}

function findApproval(context: OrgContext, approvalId: string): Approval {
  const row = context.db.all("SELECT * FROM approvals WHERE id = ?", approvalId)[0];
  if (row === undefined) throw new OrgFailure("not-found", "Approval not found.");
  return toApproval(row);
}

/** A role approver can be answered by anyone holding that role or a more senior one. */
export function canAnswer(member: Pick<OrgMember, "userId" | "role">, approver: Approver): boolean {
  return approver.kind === "user" ? member.userId === approver.userId : orgRoleRank(member.role) <= orgRoleRank(approver.role);
}

/** Only the requester or an eligible approver may inspect an approval and its message/comments. */
export function canViewApproval(member: Pick<OrgMember, "userId" | "role">, approval: Pick<Approval, "requestedBy" | "approver">): boolean {
  return approval.requestedBy === member.userId || canAnswer(member, approval.approver);
}

function publish(context: OrgContext, approval: Approval): Approval {
  context.effects.events.push({ type: "approval", approval });
  return approval;
}

export function createApproval(context: OrgContext, actor: Actor, input: CreateApprovalRequest): Approval {
  requirePermission(context, actor, "approvals.request");
  const pendingCount = integer(
    context.db.all("SELECT COUNT(*) AS count FROM approvals WHERE status = 'pending' AND expires_at > ?", nowIso(context))[0] ?? { count: 0 },
    "count"
  );
  if (pendingCount >= ORG_LIMITS.pendingApprovalsPerOrg) {
    throw new OrgFailure("quota", "This organisation has too many pending approvals.");
  }
  if (input.approver.kind === "user") {
    const exists = context.db.all("SELECT user_id FROM members WHERE user_id = ?", input.approver.userId).length > 0;
    if (!exists) throw new OrgFailure("invalid", "The approver is not a member of this organisation.");
  }
  const createdAt = context.clock.now();
  const attachments = input.attachments ?? [];
  const approval: Approval = {
    id: context.ids.next("apr"),
    title: input.title,
    message: input.message,
    requestedBy: actor.userId,
    approver: input.approver,
    source: input.source,
    attachments,
    status: "pending",
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + input.expiresInHours * 3_600_000).toISOString(),
    response: null
  };
  context.db.run(`INSERT INTO approvals (id, title, message, requested_by, approver_json, source_json, attachments_json, status, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, approval.id, approval.title, approval.message, approval.requestedBy,
  JSON.stringify(approval.approver), JSON.stringify(approval.source), JSON.stringify(approval.attachments), approval.status, approval.createdAt, approval.expiresAt);
  appendActivity(context, actor.userId, { kind: "approval.requested", approvalId: approval.id, title: approval.title });
  const webhook = readEnabledApprovalWebhook(context);
  if (webhook) {
    const orgRow = context.db.all("SELECT id, name FROM org LIMIT 1")[0];
    if (orgRow) {
      context.effects.webhookDispatches.push({
        url: webhook.url,
        orgId: text(orgRow, "id"),
        orgName: text(orgRow, "name"),
        approvalId: approval.id,
        title: approval.title,
        requestedBy: actor.name?.trim() || actor.email?.trim() || actor.userId
      });
    }
  }
  return publish(context, approval);
}

export function getApproval(context: OrgContext, actor: Actor, approvalId: string): Approval {
  const { member } = requireMember(context, actor);
  const approval = findApproval(context, approvalId);
  if (!canViewApproval(member, approval)) throw new OrgFailure("forbidden", "You do not have access to this approval.");
  return approval;
}

export function listApprovals(context: OrgContext, actor: Actor, scope: ApprovalListScope): Approval[] {
  const { member } = requireMember(context, actor);
  if (scope === "mine") {
    return context.db.all("SELECT * FROM approvals WHERE requested_by = ? ORDER BY created_at DESC LIMIT 200", actor.userId).map(toApproval);
  }
  return context.db.all("SELECT * FROM approvals WHERE status = 'pending' AND expires_at > ? ORDER BY created_at DESC LIMIT 200",
    nowIso(context)).map(toApproval).filter((approval) => canAnswer(member, approval.approver));
}

/** First valid answer wins; later answers fail with `conflict`. */
export function respondToApproval(context: OrgContext, actor: Actor, approvalId: string, input: RespondApprovalRequest): Approval {
  const { member } = requireMember(context, actor);
  const approval = findApproval(context, approvalId);
  if (!canAnswer(member, approval.approver)) throw new OrgFailure("forbidden", "This approval is not addressed to you.");
  if (approval.status !== "pending") throw new OrgFailure("conflict", `This approval is already ${approval.status}.`);
  if (approval.expiresAt <= nowIso(context)) throw new OrgFailure("conflict", "This approval has expired.");
  const response = {
    decision: input.decision,
    comment: input.comment,
    ...(input.decision === "approved" && input.editedMessage !== undefined ? { editedMessage: input.editedMessage } : {}),
    ...(input.decision === "approved" && input.editedDocuments && input.editedDocuments.length > 0 ? { editedDocuments: input.editedDocuments } : {}),
    respondedBy: actor.userId,
    respondedAt: nowIso(context)
  };
  context.db.run("UPDATE approvals SET status = ?, response_json = ? WHERE id = ?", input.decision, JSON.stringify(response), approvalId);
  appendActivity(context, actor.userId, { kind: "approval.responded", approvalId, title: approval.title, decision: input.decision });
  return publish(context, { ...approval, status: input.decision, response });
}

/** Only the requester withdraws a request, for example when their workflow is cancelled. */
export function cancelApproval(context: OrgContext, actor: Actor, approvalId: string): Approval {
  requireMember(context, actor);
  const approval = findApproval(context, approvalId);
  if (approval.requestedBy !== actor.userId) throw new OrgFailure("forbidden", "Only the requester can cancel this approval.");
  if (approval.status !== "pending") return approval;
  context.db.run("UPDATE approvals SET status = 'cancelled' WHERE id = ?", approvalId);
  appendActivity(context, actor.userId, { kind: "approval.cancelled", approvalId, title: approval.title });
  return publish(context, { ...approval, status: "cancelled" });
}

/** Expires pending approvals whose time is up. Run by the host's scheduler. */
export function expireDueApprovals(context: OrgContext): number {
  const due = context.db.all("SELECT * FROM approvals WHERE status = 'pending' AND expires_at <= ?", nowIso(context)).map(toApproval);
  for (const approval of due) {
    context.db.run("UPDATE approvals SET status = 'expired' WHERE id = ?", approval.id);
    appendActivity(context, null, { kind: "approval.expired", approvalId: approval.id, title: approval.title });
    publish(context, { ...approval, status: "expired" });
  }
  return due.length;
}

/** When the scheduler should next wake, or null when nothing is pending. */
export function nextApprovalExpiry(context: OrgContext): Date | null {
  const row = context.db.all("SELECT MIN(expires_at) AS next FROM approvals WHERE status = 'pending'")[0];
  const next = row?.["next"];
  return typeof next === "string" ? new Date(next) : null;
}
