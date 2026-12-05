import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { RequestError } from "@agentclientprotocol/sdk";
import type { ReadTextFileRequest, ReadTextFileResponse, WriteTextFileRequest, WriteTextFileResponse } from "@agentclientprotocol/sdk";
import type { AcpFilesystemAccess } from "@main/types/execution/acp.types";

function isWithinRoot(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function isWithinAnyRoot(roots: readonly string[], target: string): boolean {
  return roots.some((root) => isWithinRoot(root, target));
}

async function resolveAllowedRoots(workspaceRoot: string, additionalDirectories?: readonly string[]): Promise<string[]> {
  const realPrimary = await realpath(workspaceRoot);
  if (!additionalDirectories?.length) return [realPrimary];
  const roots = [realPrimary];
  const seen = new Set<string>([realPrimary]);
  for (const dir of additionalDirectories) {
    if (!dir || !isAbsolute(dir)) continue;
    try {
      const resolved = await realpath(dir);
      if (!seen.has(resolved)) {
        seen.add(resolved);
        roots.push(resolved);
      }
    } catch {
      // Ignore missing or unreadable extra directories so the primary workspace remains usable.
    }
  }
  return roots;
}

function isErrno(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

/**
 * Resolves `requestedPath` and guarantees its real filesystem location stays inside `workspaceRoot`
 * or one of `additionalDirectories`, blocking `..` traversal and symlink escapes for both reads and writes
 * (including not-yet-created files).
 */
export async function resolveContainedPath(
  workspaceRoot: string,
  requestedPath: string,
  mode: "read" | "write",
  additionalDirectories?: readonly string[]
): Promise<string> {
  if (!requestedPath || !isAbsolute(requestedPath)) {
    throw RequestError.invalidParams(undefined, "File path must be an absolute path");
  }
  const realRoots = await resolveAllowedRoots(workspaceRoot, additionalDirectories);
  const candidate = resolve(requestedPath);

  if (mode === "read") {
    let realTarget: string;
    try {
      realTarget = await realpath(candidate);
    } catch (error) {
      if (isErrno(error, "ENOENT")) throw RequestError.resourceNotFound(requestedPath);
      throw error;
    }
    if (!isWithinAnyRoot(realRoots, realTarget)) {
      throw RequestError.invalidParams(undefined, "Requested path is outside the workspace root");
    }
    return realTarget;
  }

  // Write mode: handle both existing targets (including symlinks) and not-yet-created paths.
  try {
    const stats = await lstat(candidate);
    if (stats.isSymbolicLink()) {
      const realTarget = await realpath(candidate);
      if (!isWithinAnyRoot(realRoots, realTarget)) {
        throw RequestError.invalidParams(undefined, "Requested path is outside the workspace root");
      }
      return realTarget;
    }
    const realParent = await realpath(dirname(candidate));
    const resolved = join(realParent, basename(candidate));
    if (!isWithinAnyRoot(realRoots, resolved)) {
      throw RequestError.invalidParams(undefined, "Requested path is outside the workspace root");
    }
    return resolved;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    if (!isErrno(error, "ENOENT")) throw error;
  }

  // Target does not exist yet: walk up to the nearest existing ancestor and verify its real path.
  const trailingSegments: string[] = [];
  let cursor = candidate;
  while (true) {
    const parent = dirname(cursor);
    trailingSegments.unshift(basename(cursor));
    if (parent === cursor) {
      throw RequestError.invalidParams(undefined, "Requested path is outside the workspace root");
    }
    cursor = parent;
    try {
      const realAncestor = await realpath(cursor);
      const resolved = join(realAncestor, ...trailingSegments);
      if (!isWithinAnyRoot(realRoots, resolved)) {
        throw RequestError.invalidParams(undefined, "Requested path is outside the workspace root");
      }
      return resolved;
    } catch (error) {
      if (isErrno(error, "ENOENT")) continue;
      throw error;
    }
  }
}

/** Slices text by 1-based starting line and optional line count per ACP `fs/read_text_file`. */
export function sliceFileLines(content: string, line?: number | null, limit?: number | null): string {
  if (line == null && limit == null) return content;
  const lines = content.split("\n");
  const startIndex = line != null ? Math.max(0, Math.floor(line) - 1) : 0;
  const endIndex = limit != null ? startIndex + Math.max(0, Math.floor(limit)) : undefined;
  return lines.slice(startIndex, endIndex).join("\n");
}

export async function handleAcpReadTextFile(access: AcpFilesystemAccess, request: ReadTextFileRequest): Promise<ReadTextFileResponse> {
  const safePath = await resolveContainedPath(access.workspaceRoot, request.path, "read", access.additionalDirectories);
  const content = await readFile(safePath, "utf8");
  return { content: sliceFileLines(content, request.line, request.limit) };
}

export async function handleAcpWriteTextFile(access: AcpFilesystemAccess, request: WriteTextFileRequest): Promise<WriteTextFileResponse> {
  if (access.readOnly) {
    throw RequestError.invalidParams(undefined, "Workspace is read-only; writing files is not permitted");
  }
  const safePath = await resolveContainedPath(access.workspaceRoot, request.path, "write", access.additionalDirectories);
  const parentDir = dirname(safePath);
  await mkdir(parentDir, { recursive: true });
  const realRoots = await resolveAllowedRoots(access.workspaceRoot, access.additionalDirectories);
  const realParent = await realpath(parentDir);
  if (!isWithinAnyRoot(realRoots, join(realParent, basename(safePath)))) {
    throw RequestError.invalidParams(undefined, "Requested path is outside the workspace root");
  }
  await writeFile(safePath, request.content, "utf8");
  return {};
}
