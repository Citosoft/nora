import type { GitlabTokenVerificationResult } from "@shared/appTypes";

export type GitlabTokenVerificationState =
  | { status: "idle" }
  | { status: "checking" }
  | GitlabTokenVerificationResult;

export interface UseGitlabTokenVerificationArgs {
  gitlabToken: string;
  gitlabHost: string;
  projectId: string | null;
  onAccountLabelResolved: (label: string | null) => void;
}

export interface UseGitlabTokenVerificationResult {
  verification: GitlabTokenVerificationState;
  retry: () => void;
}
