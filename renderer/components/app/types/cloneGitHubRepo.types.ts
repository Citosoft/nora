import type {
  CloneWorkspaceProgressPayload,
  ForgeOAuthDevicePrompt,
  GitHubRepoAuthSource,
  GitHubRepositorySummary,
  ParsedGitRepositoryInput
} from "@shared/appTypes";

export interface UseCloneGitHubRepoResult {
  repositoryInput: string;
  setRepositoryInput: (value: string) => void;
  parsedRepository: ParsedGitRepositoryInput | null;
  parentDirectory: string;
  setParentDirectory: (value: string) => void;
  directoryName: string;
  setDirectoryName: (value: string) => void;
  branch: string;
  setBranch: (value: string) => void;
  targetPathPreview: string | null;
  repositories: GitHubRepositorySummary[];
  filteredRepositories: GitHubRepositorySummary[];
  selectedRepositoryFullName: string | null;
  authSource: GitHubRepoAuthSource;
  accountLabel: string | null;
  isLoadingRepositories: boolean;
  repositoriesError: string | null;
  isGitHubOAuthConfigured: boolean;
  isConnectingGitHub: boolean;
  oauthDevicePrompt: ForgeOAuthDevicePrompt | null;
  isCloning: boolean;
  cloneProgress: CloneWorkspaceProgressPayload | null;
  cloneError: string | null;
  canClone: boolean;
  selectRepository: (repo: GitHubRepositorySummary) => void;
  refreshRepositories: () => Promise<void>;
  connectGitHub: () => Promise<void>;
  copyOAuthDeviceCode: (code: string) => Promise<void>;
  openOAuthVerificationUrl: (url: string) => void;
  browseParentDirectory: () => Promise<void>;
  handleClone: () => Promise<void>;
  handleCancelClone: () => Promise<void>;
}
