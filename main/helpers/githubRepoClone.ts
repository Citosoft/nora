import { getBoolean, getJsonArray, getJsonObject, getNumber, getString } from "@main/jsonValue";
import { buildExecutableSearchPath } from "@main/pathEnv";
import type { GitHubCloneControllerDeps } from "@main/types/githubRepoClone.types";
import type {
  ChooseCloneParentDirectoryResult,
  CloneGitHubWorkspacePayload,
  CloneGitHubWorkspaceResult,
  GitHubRepoAuthSource,
  GitHubRepositorySummary,
  ListGitHubRepositoriesPayload,
  ListGitHubRepositoriesResult
} from "@shared/appTypes";
import { normalizeCloneDirectoryName, parseGitRepositoryInput } from "@shared/gitRepositoryUrl";
import { dialog } from "electron";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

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

const GH_TOKEN_TIMEOUT_MS = 5_000;
const GITHUB_API_TIMEOUT_MS = 12_000;
const BRANCH_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,199}$/;

function buildCommandEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: buildExecutableSearchPath(process.env),
    ...extra
  };
}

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

async function resolveGitHubAuthToken(
  explicitToken?: string | null
): Promise<{ token: string | null; source: GitHubRepoAuthSource }> {
  const trimmedExplicit = explicitToken?.trim() || "";
  if (trimmedExplicit) {
    return { token: trimmedExplicit, source: "nora" };
  }

  try {
    const { stdout } = await execFileAsync("gh", ["auth", "token"], {
      env: buildCommandEnv({ GH_PROMPT_DISABLED: "1" }),
      timeout: GH_TOKEN_TIMEOUT_MS
    });
    const cliToken = stdout.trim();
    if (cliToken) {
      return { token: cliToken, source: "gh-cli" };
    }
  } catch {
    // `gh` is not installed or not authenticated; fall back cleanly.
  }

  return { token: null, source: "none" };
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

function sanitizeCloneErrorMessage(stderrText: string, token: string | null): string {
  let cleaned = stderrText.trim();
  if (token) {
    cleaned = cleaned.split(token).join("[redacted]");
  }
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const fatalLine = lines.find((line) => /^fatal:/i.test(line)) ?? lines[lines.length - 1] ?? "";

  if (/authentication failed|could not read username|permission denied|terminal prompts disabled/i.test(cleaned)) {
    return "Authentication failed while cloning. Connect GitHub in Settings → Integrations, run `gh auth login`, or use an SSH URL with your SSH key.";
  }
  if (/repository .* not found/i.test(cleaned)) {
    return "Repository not found. Check the URL or connect GitHub if this is a private repository.";
  }
  if (/remote branch .* not found/i.test(cleaned)) {
    return fatalLine.replace(/^fatal:\s*/i, "") || "The requested branch was not found in the remote repository.";
  }
  return fatalLine.replace(/^fatal:\s*/i, "") || "Failed to clone repository.";
}

function extractLatestProgressLine(chunk: string, token: string | null): string | null {
  let sanitized = chunk;
  if (token) {
    sanitized = sanitized.split(token).join("[redacted]");
  }
  const parts = sanitized
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const candidate = parts[index];
    if (/^(Cloning into|remote:|Receiving objects|Resolving deltas|Updating files|Checking out files)/i.test(candidate)) {
      return candidate.replace(/^remote:\s*/i, "");
    }
  }
  return null;
}

export function createGitHubCloneController(deps: GitHubCloneControllerDeps): {
  getDefaultCloneParentDirectory: () => string;
  chooseCloneParentDirectory: (defaultPath?: string) => Promise<ChooseCloneParentDirectoryResult>;
  listGitHubRepositories: (payload: ListGitHubRepositoriesPayload) => Promise<ListGitHubRepositoriesResult>;
  cloneGitHubWorkspace: (payload: CloneGitHubWorkspacePayload) => Promise<CloneGitHubWorkspaceResult>;
  cancelActiveClone: () => Promise<void>;
} {
  let activeCloneProcess: ChildProcess | null = null;
  let activeCloneCancelled = false;

  const cancelActiveClone = async (): Promise<void> => {
    if (!activeCloneProcess) {
      return;
    }
    activeCloneCancelled = true;
    try {
      activeCloneProcess.kill("SIGTERM");
    } catch {
      // Process may already have exited.
    }
  };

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
    if (activeCloneProcess) {
      throw new Error("Another repository clone is already in progress.");
    }

    const parsed = parseGitRepositoryInput(payload.repository);
    if (!parsed) {
      throw new Error("Enter a valid GitHub repository URL or owner/repo shorthand.");
    }

    const parentDirectory = payload.parentDirectory.trim();
    if (!parentDirectory || !path.isAbsolute(parentDirectory)) {
      throw new Error("Choose a valid local destination folder.");
    }

    const directoryName = normalizeCloneDirectoryName(payload.directoryName?.trim() || parsed.repoName);
    if (!directoryName) {
      throw new Error("Folder name can use letters, numbers, dots, underscores, and hyphens.");
    }

    const branch = payload.branch?.trim() || "";
    if (branch && (!BRANCH_NAME_PATTERN.test(branch) || branch.includes(".."))) {
      throw new Error("Enter a valid branch name.");
    }

    await mkdir(parentDirectory, { recursive: true });
    const targetPath = path.join(parentDirectory, directoryName);

    let targetExistedBeforeClone = false;
    try {
      const existingStat = await stat(targetPath);
      targetExistedBeforeClone = true;
      if (!existingStat.isDirectory()) {
        throw new Error(`A file already exists at "${targetPath}". Choose a different folder name.`);
      }
      const existingEntries = await readdir(targetPath);
      if (existingEntries.length > 0) {
        throw new Error(`Folder "${targetPath}" already exists and is not empty. Choose a different folder name or open it as a local folder.`);
      }
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") {
        throw error;
      }
    }

    const auth = parsed.protocol === "https" && parsed.isGitHub
      ? await resolveGitHubAuthToken(payload.githubToken)
      : { token: null, source: "none" as const };

    const gitEnvExtras: Record<string, string> = {
      GIT_TERMINAL_PROMPT: "0"
    };
    if (auth.token) {
      const encoded = Buffer.from(`x-access-token:${auth.token}`).toString("base64");
      gitEnvExtras.GIT_CONFIG_COUNT = "1";
      gitEnvExtras.GIT_CONFIG_KEY_0 = `http.https://${parsed.host}/.extraheader`;
      gitEnvExtras.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${encoded}`;
    }

    const gitArgs = ["clone", "--progress"];
    if (branch) {
      gitArgs.push("--branch", branch);
    }
    gitArgs.push("--", parsed.cloneUrl, targetPath);

    deps.notifyCloneProgress({
      stage: "cloning",
      detail: `Cloning ${parsed.displayName}…`
    });

    activeCloneCancelled = false;

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn("git", gitArgs, {
          cwd: parentDirectory,
          env: buildCommandEnv(gitEnvExtras),
          stdio: ["ignore", "pipe", "pipe"]
        });
        activeCloneProcess = child;

        let stderrBuffer = "";
        child.stderr.on("data", (chunk: Buffer) => {
          const text = chunk.toString("utf8");
          stderrBuffer += text;
          const progressLine = extractLatestProgressLine(text, auth.token);
          if (progressLine) {
            deps.notifyCloneProgress({
              stage: "cloning",
              detail: progressLine
            });
          }
        });

        child.on("error", (error: Error) => {
          activeCloneProcess = null;
          if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            reject(new Error("Git is not installed or not available in PATH."));
            return;
          }
          reject(new Error(error.message || "Failed to start git clone."));
        });

        child.on("close", (code) => {
          activeCloneProcess = null;
          if (activeCloneCancelled) {
            reject(new Error("Clone cancelled."));
            return;
          }
          if (code === 0) {
            resolve();
            return;
          }
          reject(new Error(sanitizeCloneErrorMessage(stderrBuffer, auth.token)));
        });
      });
    } catch (error: unknown) {
      if (!targetExistedBeforeClone) {
        await rm(targetPath, { recursive: true, force: true }).catch(() => undefined);
      }
      throw error;
    }

    deps.notifyCloneProgress({
      stage: "opening",
      detail: `Opening ${directoryName}…`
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
