import { getBoolean, getJsonArray, getJsonObject, getNumber, getString } from "@main/jsonValue";
import type { GitHubCloneControllerDeps } from "@main/types/githubRepoClone.types";
import type {
  ChooseCloneParentDirectoryResult,
  CloneGitHubWorkspacePayload,
  CloneGitHubWorkspaceResult,
  GitHubRepositorySummary,
  ListGitHubRepositoriesPayload,
  ListGitHubRepositoriesResult
} from "@shared/appTypes";
import { dialog } from "electron";
import { cloneRepository, resolveGitHubAuthToken } from "./cloneRepository";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_DEV_FOLDER_CANDIDATES = [
  "dev",
  "Projects",
  "projects",
  "Code",
  "code",
  "Workspace",
  "workspace",
  "GitHub",
  "src"
] as const;

const GITHUB_API_TIMEOUT_MS = 12_000;

export function resolveDefaultCloneParentDirectory(): string {
  const homeDir = os.homedir();
  for (const candidate of DEFAULT_DEV_FOLDER_CANDIDATES) {
    const fullPath = path.join(homeDir, candidate);
    try {
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
        return fullPath;
      }
    } catch {
      // Ignore inaccessible candidate directories.
    }
  }
  return homeDir;
}

function mapGitHubRepositoryItem(rawItem: unknown): GitHubRepositorySummary | null {
  const item = getJsonObject(rawItem);
  if (!item) {
    return null;
  }
  const id = getNumber(item.id);
  const name = getString(item.name);
  const fullName = getString(item.full_name);
  const cloneUrl = getString(item.clone_url);
  const sshUrl = getString(item.ssh_url);
  const htmlUrl = getString(item.html_url);
  if (id === null || !name || !fullName || !cloneUrl || !sshUrl || !htmlUrl) {
    return null;
  }
  const ownerObject = getJsonObject(item.owner);
  const owner = getString(ownerObject?.login) ?? fullName.split("/")[0] ?? "";
  return {
    id,
    name,
    fullName,
    owner,
    description: getString(item.description),
    isPrivate: getBoolean(item.private) === true,
    defaultBranch: getString(item.default_branch) ?? "main",
    cloneUrl,
    sshUrl,
    htmlUrl,
    language: getString(item.language),
    pushedAt: getString(item.pushed_at)
  };
}

async function fetchGitHubJson(url: string, token: string): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GITHUB_API_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28"
      }
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export async function listGitHubRepositories(
  payload: ListGitHubRepositoriesPayload
): Promise<ListGitHubRepositoriesResult> {
  const { token, source } = await resolveGitHubAuthToken(payload.githubToken);
  if (!token) {
    return {
      repositories: [],
      authSource: "none",
      accountLabel: null,
      errorMessage: null
    };
  }

  try {
    const [reposRes, userRes] = await Promise.all([
      fetchGitHubJson(
        "https://api.github.com/user/repos?sort=pushed&direction=desc&per_page=100&affiliation=owner,collaborator,organization_member",
        token
      ),
      fetchGitHubJson("https://api.github.com/user", token).catch(() => null)
    ]);

    const userObj = userRes?.ok ? getJsonObject(userRes.data) : null;
    const accountLabel = getString(userObj?.login);

    if (!reposRes.ok) {
      const errorObj = getJsonObject(reposRes.data);
      const apiMessage = getString(errorObj?.message);
      const errorMessage =
        reposRes.status === 401
          ? "GitHub authentication expired or invalid. Reconnect GitHub in Settings → Integrations or run `gh auth login`."
          : apiMessage || `GitHub returned status ${reposRes.status}.`;
      return {
        repositories: [],
        authSource: source,
        accountLabel,
        errorMessage
      };
    }

    const items = getJsonArray(reposRes.data) ?? [];
    const repositories = items
      .map(mapGitHubRepositoryItem)
      .filter((repo): repo is GitHubRepositorySummary => repo !== null);

    return {
      repositories,
      authSource: source,
      accountLabel,
      errorMessage: null
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unable to load GitHub repositories.";
    return {
      repositories: [],
      authSource: source,
      accountLabel: null,
      errorMessage: message
    };
  }
}

export function createGitHubCloneController(deps: GitHubCloneControllerDeps): {
  getDefaultCloneParentDirectory: () => string;
  chooseCloneParentDirectory: (defaultPath?: string) => Promise<ChooseCloneParentDirectoryResult>;
  listGitHubRepositories: (payload: ListGitHubRepositoriesPayload) => Promise<ListGitHubRepositoriesResult>;
  cloneGitHubWorkspace: (payload: CloneGitHubWorkspacePayload) => Promise<CloneGitHubWorkspaceResult>;
  cancelActiveClone: () => Promise<void>;
} {
  let activeClone: AbortController | null = null;

  const cancelActiveClone = async (): Promise<void> => { activeClone?.abort(); };

  const chooseCloneParentDirectory = async (defaultPath?: string): Promise<ChooseCloneParentDirectoryResult> => {
    const mainWindow = deps.getMainWindow();
    if (!mainWindow) {
      return { directory: null };
    }
    const resolvedDefault =
      defaultPath && fs.existsSync(defaultPath) ? defaultPath : resolveDefaultCloneParentDirectory();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose destination folder for cloned repository",
      defaultPath: resolvedDefault,
      properties: ["openDirectory", "createDirectory"]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { directory: null };
    }
    return { directory: result.filePaths[0] };
  };

  const cloneGitHubWorkspace = async (
    payload: CloneGitHubWorkspacePayload
  ): Promise<CloneGitHubWorkspaceResult> => {
    if (activeClone) {
      throw new Error("Another repository clone is already in progress.");
    }

    const controller = new AbortController();
    activeClone = controller;
    let targetPath: string;
    try {
      targetPath = await cloneRepository({ ...payload, signal: controller.signal,
        onProgress: (detail) => deps.notifyCloneProgress({ stage: "cloning", detail }) });
    } finally { activeClone = null; }

    deps.notifyCloneProgress({
      stage: "opening",
      detail: `Opening ${path.basename(targetPath)}…`
    });

    const state = await deps.withSnapshot(() => deps.selectProject(targetPath));
    return {
      state,
      projectRoot: targetPath
    };
  };

  return {
    getDefaultCloneParentDirectory: resolveDefaultCloneParentDirectory,
    chooseCloneParentDirectory,
    listGitHubRepositories,
    cloneGitHubWorkspace,
    cancelActiveClone
  };
}
