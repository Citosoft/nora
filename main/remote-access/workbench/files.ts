import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { localWorkspaceRootsEqual, resolveProjectCheckoutTarget } from "@main/orchestrator/workspacePathResolution";
import type { WorkbenchCheckout, WorkbenchDeps, WorkbenchFiles, WorkbenchOperations } from "@main/types/remote-access/workbench.types";
import { WORKBENCH_LIMITS } from "@shared/remote-access/workbench";
import type { FilesRequest, RemoteFileContent, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import { isNodeError } from "@main/nodeErrors";
import { RuntimeFailure } from "../http/failure";
import { gitFailure, readCheckoutChanges, summarizeFile } from "./git";

const versionOf = (content: Buffer): string => createHash("sha256").update(content).digest("hex");
const DONE: WorkbenchResponse = { kind: "done" };

async function readExisting(location: string): Promise<Buffer | null> {
  try { return await readFile(location); }
  catch (error) { if (isNodeError(error) && error.code === "ENOENT") return null; throw error; }
}

/** Links that lead out of the workspace work on this computer, but other devices are kept to what the workspace holds. */
async function requireInside(root: string, relativePath: string): Promise<void> {
  const realRoot = await realpath(root);
  let candidate = path.resolve(root, relativePath);
  while (true) {
    const real = await realpath(candidate).catch(() => null);
    if (real !== null) {
      const relative = path.relative(realRoot, real);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new RuntimeFailure("forbidden", "This is outside the workspace.");
      return;
    }
    const parent = path.dirname(candidate);
    if (parent === candidate) return;
    candidate = parent;
  }
}

async function readContent(operations: WorkbenchOperations, { target, workspaceId }: WorkbenchCheckout, filePath: string): Promise<RemoteFileContent> {
  const location = await operations.locate(target, workspaceId, filePath);
  const details = await stat(location).catch(() => null);
  if (!details?.isFile()) throw new RuntimeFailure("not-found", `${filePath} no longer exists.`);
  const mimeType = operations.imageType(filePath);
  const isImage = mimeType.startsWith("image/");
  if (details.size > (isImage ? WORKBENCH_LIMITS.imageBytes : WORKBENCH_LIMITS.textBytes)) return { kind: "unavailable", reason: "This file is too large to open from another computer." };
  const content = await readFile(location);
  if (isImage) return { kind: "image", mimeType, data: content.toString("base64") };
  // Saving a file that is not plain text as text would damage it.
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(content); }
  catch { return { kind: "unavailable", reason: "This file is not text, so it cannot be shown here." }; }
  return text.includes("\0") ? { kind: "unavailable", reason: "This file is not text, so it cannot be shown here." } : { kind: "text", text, version: versionOf(content) };
}

export function createWorkbenchFiles({ operations, workspaces }: WorkbenchDeps): WorkbenchFiles {
  const checkout: WorkbenchFiles["checkout"] = async (workspaceId, checkoutPath) => {
    const workspace = workspaces().find((entry) => entry.id === workspaceId);
    if (!workspace) throw new RuntimeFailure("not-found", "This workspace is no longer on that computer.");
    const root = { path: workspace.path };
    const isGit = !workspace.personal && await operations.execGit(root, ["rev-parse", "--git-dir"]).then(() => true, () => false);
    const versionControl = isGit ? "git" as const : "none" as const;
    if (checkoutPath === null || localWorkspaceRootsEqual(checkoutPath, workspace.path)) return { workspaceId, target: root, versionControl };
    if (!isGit) throw new RuntimeFailure("forbidden", "This checkout is not part of the workspace.");
    const target = await resolveProjectCheckoutTarget({ rootPath: workspace.path }, checkoutPath, operations.execGit)
      .catch(() => { throw new RuntimeFailure("not-found", "This checkout no longer exists."); });
    return { workspaceId, target, versionControl };
  };

  const answer = async (request: FilesRequest, found: WorkbenchCheckout): Promise<WorkbenchResponse> => {
    const { workspaceId, target, versionControl } = found;
    switch (request.kind) {
      case "files": {
        const [paths, directories] = await Promise.all([operations.listFiles(target, versionControl), operations.listDirectories(target, versionControl)]);
        return { kind: "files", paths: paths.slice(0, WORKBENCH_LIMITS.paths), directories: directories.slice(0, WORKBENCH_LIMITS.paths),
          truncated: paths.length > WORKBENCH_LIMITS.paths || directories.length > WORKBENCH_LIMITS.paths };
      }
      case "search-files": return { kind: "search-results", results: (await operations.search(target, request.query, request.caseSensitive, versionControl))
        .map(({ path: filePath, lineNumber, lineText, matchCount }) => ({ path: filePath, lineNumber, lineText: lineText?.slice(0, 500) ?? null, matchCount })) };
      case "read-file": return { kind: "file", content: await readContent(operations, found, request.path) };
      case "write-file": {
        const current = await readExisting(await operations.locate(target, workspaceId, request.path));
        if ((current ? versionOf(current) : null) !== request.version) {
          throw new RuntimeFailure("conflict", request.version === null ? `${request.path} already exists.` : `${request.path} changed on that computer since you opened it. Reopen it to see the new version.`);
        }
        await operations.write(target, workspaceId, request.path, request.text);
        return { kind: "saved", version: versionOf(Buffer.from(request.text)) };
      }
      case "create-directory": await operations.createDirectory(target, workspaceId, request.path); return DONE;
      case "move-file": await operations.move(target, workspaceId, request.path, request.toPath); return DONE;
      case "delete-file": await operations.remove(target, workspaceId, request.path); return DONE;
      case "changes": return { kind: "changes", changes: versionControl === "git" ? await readCheckoutChanges(operations, target) : { git: null, files: [], truncated: false } };
    }
    if (versionControl !== "git") throw new RuntimeFailure("unavailable", "This folder is not a Git repository.");
    switch (request.kind) {
      case "diff": {
        const files = await (request.commit ? operations.readCommit(target, request.commit) : operations.readChanges(target));
        const file = files.find((entry) => entry.path === request.path);
        if (!file) throw new RuntimeFailure("not-found", `${request.path} no longer has changes.`);
        return { kind: "diff", diff: file.diff.length > WORKBENCH_LIMITS.diffCharacters ? "This diff is too large to show from another computer." : file.diff };
      }
      case "commit-files": return { kind: "commit-files", files: (await operations.readCommit(target, request.commit)).slice(0, WORKBENCH_LIMITS.changes).map(summarizeFile) };
      case "commit": await operations.commit(target, request.message, request.paths); return DONE;
      case "push": await operations.push(target); return DONE;
      case "pull": await operations.pull(target); return DONE;
      case "discard": {
        const file = (await operations.readChanges(target)).find((entry) => entry.path === request.path);
        if (file) await operations.discard(target, file.path, file.status);
        return DONE;
      }
      case "switch-branch": await operations.execGit(target, ["checkout", request.branch, "--"]); return DONE;
    }
  };

  return {
    checkout,
    async handle(request) {
      const found = await checkout(request.workspaceId, request.checkoutPath);
      try {
        for (const relativePath of ["path" in request ? request.path : null, request.kind === "move-file" ? request.toPath : null]) {
          if (relativePath !== null) await requireInside(found.target.path, relativePath);
        }
        return await answer(request, found);
      }
      catch (error) {
        if (error instanceof RuntimeFailure) throw error;
        throw new RuntimeFailure("unavailable", gitFailure(error) ?? (error instanceof Error && error.message ? error.message.slice(0, 500) : "That could not be done on that computer."));
      }
    }
  };
}
