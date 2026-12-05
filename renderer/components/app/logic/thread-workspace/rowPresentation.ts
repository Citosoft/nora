import type { ForgeBranchPullRequestStatus } from "@shared/appTypes";
import type { ThreadListRow, ThreadRowPresentation, ThreadRowStatusDot } from "@/components/app/types/thread-workspace/list.types";
import type { WorkspaceAvatarIdentity } from "@/components/app/types/workspaceAvatar.types";

function resolveStatusDot(row: Pick<ThreadListRow, "status" | "attention" | "waitingOn" | "working" | "unread">): ThreadRowStatusDot | null {
  if (row.status === "Failed") {
    return { tone: "destructive", pulse: false, label: row.status };
  }
  if (row.waitingOn) {
    return { tone: "warning", pulse: false, label: `${row.waitingOn.name} is waiting for you` };
  }
  if (row.attention) {
    return { tone: "warning", pulse: false, label: row.status };
  }
  if (row.working) {
    return { tone: "primary", pulse: true, label: row.status };
  }
  if (row.unread) {
    return { tone: "primary", pulse: false, label: "Unread completion" };
  }
  if (row.status === "Settled") {
    return { tone: "success", pulse: false, label: row.status };
  }
  return null;
}

/** Shared label, tooltip metadata, and compact status dot for expanded and collapsed thread rows. */
export function buildThreadRowPresentation(
  row: ThreadListRow,
  workspace: WorkspaceAvatarIdentity | null,
  request: ForgeBranchPullRequestStatus | null
): ThreadRowPresentation {
  const linkedRequest = request?.pullRequestNumber ? request : null;
  const requestLabel = linkedRequest ? `PR / MR #${linkedRequest.pullRequestNumber} · ${linkedRequest.label}` : null;
  const timestamp = Date.parse(row.updatedAt);
  const activityDate = Number.isFinite(timestamp) ? `Last activity ${new Date(timestamp).toLocaleString()}` : null;
  const stateLabel = row.waitingOn
    ? `, ${row.waitingOn.name} is waiting for you`
    : row.attention || row.status === "Interrupted"
      ? `, ${row.status.toLocaleLowerCase()}`
      : "";
  const ariaLabel = `Open ${row.title}${workspace ? `, workspace ${workspace.name}` : ""}${stateLabel}${row.unread ? ", unread completion" : ""}${requestLabel ? `, ${requestLabel}` : ""}`;
  return {
    requestLabel,
    activityDate,
    ariaLabel,
    statusDot: resolveStatusDot(row)
  };
}
