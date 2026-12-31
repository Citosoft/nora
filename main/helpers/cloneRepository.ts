import { buildExecutableSearchPath } from "@main/pathEnv";
import type { CloneRepositoryOptions } from "@main/types/githubRepoClone.types";
import type { GitHubRepoAuthSource } from "@shared/appTypes";
import { normalizeCloneDirectoryName, parseGitRepositoryInput } from "@shared/gitRepositoryUrl";
import { execFile, spawn } from "node:child_process";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const GH_TOKEN_TIMEOUT_MS = 5_000;
const BRANCH_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,199}$/;

function buildCommandEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: buildExecutableSearchPath(process.env),
    ...extra
  };
}

export async function resolveGitHubAuthToken(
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
    return "Repository not found. Check the URL, or sign in to GitHub on this computer if the repository is private.";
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

/** Clones into a new folder and returns its path; a failed or cancelled clone leaves nothing behind. */
export async function cloneRepository(options: CloneRepositoryOptions): Promise<string> {
  const { signal, onProgress } = options;
  const parsed = parseGitRepositoryInput(options.repository);
  if (!parsed) {
    throw new Error("Enter a valid GitHub repository URL or owner/repo shorthand.");
  }

  const parentDirectory = options.parentDirectory.trim();
  if (!parentDirectory || !path.isAbsolute(parentDirectory)) {
    throw new Error("Choose a valid local destination folder.");
  }

  const directoryName = normalizeCloneDirectoryName(options.directoryName?.trim() || parsed.repoName);
  if (!directoryName) {
    throw new Error("Folder name can use letters, numbers, dots, underscores, and hyphens.");
  }

  const branch = options.branch?.trim() || "";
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
    ? await resolveGitHubAuthToken(options.githubToken)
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

  onProgress(`Cloning ${parsed.displayName}…`);

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn("git", gitArgs, {
        cwd: parentDirectory,
        env: buildCommandEnv(gitEnvExtras),
        stdio: ["ignore", "pipe", "pipe"],
        signal
      });

      let stderrBuffer = "";
      child.stderr.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        stderrBuffer += text;
        const progressLine = extractLatestProgressLine(text, auth.token);
        if (progressLine) {
          onProgress(progressLine);
        }
      });

      child.on("error", (error: Error) => {
        // Cleaning up has to wait until git has gone, which "close" reports.
        if (signal.aborted) {
          return;
        }
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          reject(new Error("Git is not installed or not available in PATH."));
          return;
        }
        reject(new Error(error.message || "Failed to start git clone."));
      });

      child.on("close", (code) => {
        if (signal.aborted) {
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

  return targetPath;
}
