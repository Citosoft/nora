import type { ForgeProvider, ForgeWorkItemDetail, ForgeWorkItemKind } from "@shared/appTypes";
import type { ForgeDiffSummary, ForgeStateBadge } from "@/components/app/types/forge-items/detail.types";

export function resolveForgeDetailProvider(
  detail: Pick<ForgeWorkItemDetail, "item"> | null | undefined,
  fallback: ForgeProvider = "github"
): ForgeProvider {
  if (!detail) return fallback;
  if (detail.item.id.startsWith("gitlab-")) return "gitlab";
  try {
    const { pathname } = new URL(detail.item.webUrl);
    if (/\/-\/(issues|merge_requests)\//.test(pathname)) return "gitlab";
  } catch {
    // Fall back to configured repo provider when URL parsing fails.
  }
  return fallback;
}

export function formatForgeReferenceNumber(
  kind: ForgeWorkItemKind,
  provider: ForgeProvider,
  number: number
): string {
  return `${kind === "pull_request" && provider === "gitlab" ? "!" : "#"}${number}`;
}

export function resolveForgeStateBadge(state: string, draft = false): ForgeStateBadge {
  const normalized = state.trim().toLowerCase();
  if (draft && (normalized === "open" || normalized === "opened" || normalized === "draft")) {
    return { label: "Draft", variant: "warning" };
  }
  if (normalized === "merged") {
    return { label: "Merged", variant: "success" };
  }
  if (normalized === "open" || normalized === "opened") {
    return { label: "Open", variant: "success" };
  }
  if (normalized === "draft" || normalized === "reopened") {
    return { label: normalized === "draft" ? "Draft" : "Reopened", variant: "warning" };
  }
  if (normalized === "closed" || normalized === "declined") {
    return { label: normalized === "declined" ? "Declined" : "Closed", variant: "destructive" };
  }
  return { label: state.trim() || "Unknown", variant: "outline" };
}

export function getAuthorInitials(author: string | null): string {
  const normalized = (author || "?").trim();
  if (!normalized) return "?";
  const parts = normalized.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return normalized.slice(0, 2).toUpperCase();
}

export function summarizeForgeDiffStats(
  changes: readonly Pick<ForgeWorkItemDetail["changes"][number], "additions" | "deletions">[]
): ForgeDiffSummary {
  let additions = 0;
  let deletions = 0;
  for (const change of changes) {
    additions += change.additions;
    deletions += change.deletions;
  }
  return { fileCount: changes.length, additions, deletions };
}

export function formatForgeDetailTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
