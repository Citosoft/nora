import type { AppState } from "./session.types";

export interface ParsedGitRepositoryInput {
  /** Normalized clone URL suitable for `git clone`. */
  cloneUrl: string;
  /** Protocol used for cloning. */
  protocol: "https" | "ssh";
  /** Lowercased remote host name (for example `github.com`). */
  host: string;
  /** Repository owner or organization path when known. */
  owner: string | null;
  /** Repository name without the `.git` suffix. */
  repoName: string;
  /** Display label such as `owner/repo` when available. */
  displayName: string;
  /** True when the remote points to GitHub (`github.com` or `*.github.com`). */
  isGitHub: boolean;
}

export interface GitHubRepositorySummary {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  description: string | null;
  isPrivate: boolean;
  defaultBranch: string;
  cloneUrl: string;
  sshUrl: string;
  htmlUrl: string;
  language: string | null;
  pushedAt: string | null;
}

export interface ListGitHubRepositoriesPayload {
  githubToken?: string | null;
  query?: string;
}

export type GitHubRepoAuthSource = "nora" | "gh-cli" | "none";

export interface ListGitHubRepositoriesResult {
  repositories: GitHubRepositorySummary[];
  authSource: GitHubRepoAuthSource;
  accountLabel: string | null;
  errorMessage: string | null;
}

export interface CloneGitHubWorkspacePayload {
  /** Repository URL or `owner/repo` shorthand. */
  repository: string;
  /** Parent directory where the cloned repository folder will be created. */
  parentDirectory: string;
  /** Optional directory name override (defaults to the parsed repository name). */
  directoryName?: string;
  /** Optional branch name to check out during clone. */
  branch?: string;
  /** Optional GitHub token from Nora settings (falls back to `gh auth token`). */
  githubToken?: string | null;
}

export interface CloneGitHubWorkspaceResult {
  state: AppState;
  projectRoot: string;
}

export interface CloneWorkspaceProgressPayload {
  stage: "cloning" | "opening";
  detail: string;
}

export interface ChooseCloneParentDirectoryResult {
  directory: string | null;
}
