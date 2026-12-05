import type { CheckpointUnavailableReason } from "@shared/types/conversation/review.types";

/** Explains why a turn's changes fell back to a whole-workspace observation. */
export function describeAttributionUnavailable(reason: CheckpointUnavailableReason | undefined): string {
  switch (reason) {
    case "limit-exceeded": return "the workspace has too many files (over 5,000) or took too long to snapshot";
    case "workspace-changed": return "files were changing while the snapshot was taken";
    case "unsupported": return "the workspace contains a file Nora can't snapshot";
    case "capture-failed": return "Git couldn't list the workspace's files";
    case "interrupted": return "the turn was interrupted before its changes could be captured";
    case undefined: return "no snapshot was taken for this turn";
  }
}
