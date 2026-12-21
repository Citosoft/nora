import fs from "node:fs/promises";
import path from "node:path";
import { ORG_LIMITS } from "@shared/org-server/constants";
import type { LoopReviewLink } from "@shared/appTypes";
import type { ApprovalAttachment, ApprovalDocumentEdit } from "@shared/types/org-server/approvals.types";
import type { ApprovalPacket, BuildApprovalPacketInput } from "@main/types/approvalPacket.types";

const MAX_READ_BYTES = 128 * 1024;
const TRUNCATED_NOTICE = "\n\n_(Truncated for approval preview.)_";

function normalizeRelativeReviewPath(raw: string): string | null {
  const trimmed = raw.trim().replaceAll("\\", "/").replace(/^\.\//, "");
  if (!trimmed || trimmed.length > ORG_LIMITS.approvalAttachmentPathMaxLength) return null;
  if (trimmed.startsWith("/") || /^[A-Za-z]:/.test(trimmed)) return null;
  const segments = trimmed.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
  return segments.join("/");
}

function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function readConfinedTextAttachment(worktreePath: string, relativePath: string): Promise<ApprovalAttachment | null> {
  const normalized = normalizeRelativeReviewPath(relativePath);
  if (!normalized) return null;
  try {
    const rootReal = await fs.realpath(worktreePath);
    const candidate = path.resolve(rootReal, normalized);
    const targetReal = await fs.realpath(candidate);
    const rel = path.relative(rootReal, targetReal);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;

    const stat = await fs.stat(targetReal);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_READ_BYTES) return null;
    const raw = await fs.readFile(targetReal);
    // Reject binary files cleanly by checking for NUL bytes.
    if (raw.includes(0)) return null;

    const decoded = raw.toString("utf8").trimEnd();
    if (!decoded) return null;
    const maxChars = ORG_LIMITS.approvalAttachmentContentMaxLength;
    const content = decoded.length > maxChars
      ? `${decoded.slice(0, maxChars - TRUNCATED_NOTICE.length).trimEnd()}${TRUNCATED_NOTICE}`
      : decoded;

    return {
      kind: "document",
      title: path.basename(normalized).slice(0, ORG_LIMITS.approvalAttachmentTitleMaxLength),
      content,
      path: normalized
    };
  } catch {
    return null;
  }
}

/**
 * Builds a self-contained Markdown review packet (and optional confined document/link attachments)
 * so an organisation approver can evaluate a workflow stage without access to local files.
 */
export async function buildApprovalPacket(input: BuildApprovalPacketInput): Promise<ApprovalPacket> {
  const { run, role, iteration, worktreePath } = input;
  const stageNameById = new Map(run.roles.map((entry) => [entry.roleId, entry.name]));

  const sections: string[] = [];
  const instructions = role.instructions.trim();
  if (instructions) sections.push(instructions);
  if (run.objective.trim()) sections.push(`**Objective:** ${run.objective.trim()}`);

  const stageResults = iteration.results.length > 0
    ? iteration.results
    : (run.iterations.at(-2)?.results ?? []);

  if (stageResults.length === 1) {
    const only = stageResults[0];
    const name = stageNameById.get(only.roleId) ?? only.roleId;
    if (only.summary.trim()) sections.push(`### ${name}\n\n${only.summary.trim()}`);
  } else if (stageResults.length > 1) {
    const blocks = stageResults
      .filter((entry) => entry.summary.trim().length > 0)
      .map((entry) => `#### ${stageNameById.get(entry.roleId) ?? entry.roleId}\n\n${entry.summary.trim()}`);
    if (blocks.length > 0) sections.push(`### Earlier stages\n\n${blocks.join("\n\n")}`);
  }

  const rawMessage = sections.join("\n\n");
  const message = rawMessage.length > ORG_LIMITS.approvalMessageMaxLength
    ? `${rawMessage.slice(0, ORG_LIMITS.approvalMessageMaxLength - TRUNCATED_NOTICE.length).trimEnd()}${TRUNCATED_NOTICE}`
    : rawMessage;

  const attachments: ApprovalAttachment[] = [];

  // Collect review file paths configured on the approval stage plus any flagged by earlier stages.
  const filePaths = new Set<string>();
  for (const configured of role.approval?.reviewFiles ?? []) {
    const normalized = normalizeRelativeReviewPath(configured);
    if (normalized) filePaths.add(normalized);
  }
  for (const result of stageResults) {
    for (const reported of result.reviewFiles ?? []) {
      const normalized = normalizeRelativeReviewPath(reported);
      if (normalized) filePaths.add(normalized);
    }
  }

  if (worktreePath && filePaths.size > 0) {
    for (const relativePath of filePaths) {
      if (attachments.length >= ORG_LIMITS.approvalMaxAttachments) break;
      const doc = await readConfinedTextAttachment(worktreePath, relativePath);
      if (doc) attachments.push(doc);
    }
  }

  // Collect safe http/https links reported by earlier stages.
  const seenUrls = new Set<string>();
  const links: LoopReviewLink[] = stageResults.flatMap((result) => result.links ?? []);
  for (const link of links) {
    if (attachments.length >= ORG_LIMITS.approvalMaxAttachments) break;
    const url = link.url.trim();
    const label = link.label.trim();
    if (!label || !url || url.length > ORG_LIMITS.approvalLinkUrlMaxLength || !isSafeHttpUrl(url) || seenUrls.has(url)) continue;
    seenUrls.add(url);
    attachments.push({
      kind: "link",
      label: label.slice(0, ORG_LIMITS.approvalAttachmentTitleMaxLength),
      url
    });
  }

  return {
    title: `${run.definition.name}: ${role.name}`.trim().slice(0, ORG_LIMITS.approvalTitleMaxLength) || "Workflow approval",
    message,
    attachments
  };
}

/**
 * Writes approver document edits back into existing files inside the workflow's worktree.
 * Strictly confined via `realpath` containment checks so an approval response can never touch files outside the worktree.
 */
export async function applyApprovedDocumentEdits(
  worktreePath: string | null,
  edits: readonly ApprovalDocumentEdit[] | undefined
): Promise<string[]> {
  if (!worktreePath || !edits || edits.length === 0) return [];
  const applied: string[] = [];
  let rootReal: string;
  try {
    rootReal = await fs.realpath(worktreePath);
  } catch {
    return applied;
  }
  for (const edit of edits) {
    const normalized = normalizeRelativeReviewPath(edit.path);
    if (!normalized) continue;
    try {
      const candidate = path.resolve(rootReal, normalized);
      const targetReal = await fs.realpath(candidate);
      const rel = path.relative(rootReal, targetReal);
      if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) continue;
      const stat = await fs.stat(targetReal);
      if (!stat.isFile()) continue;
      await fs.writeFile(targetReal, edit.content, "utf8");
      applied.push(normalized);
    } catch {
      // Skip files that no longer exist or cannot be written.
    }
  }
  return applied;
}
