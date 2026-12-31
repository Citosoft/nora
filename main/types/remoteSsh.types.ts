import type { SshConnectionTargetPayload } from "@shared/appTypes";

export interface EffectiveSshConfig {
  hostname: string | null;
  user: string | null;
  port: number | null;
}

export interface ResolvedSshTarget {
  host: string;
  user: string;
  port: number | null;
  alias: string | null;
  remotePath: string;
}

export type RemotePathInspectionState = "ok" | "missing" | "not_directory" | "no_access";

export interface ParsedRemotePathInspection {
  homeDirectory: string | null;
  state: RemotePathInspectionState;
  resolvedPath: string | null;
  isGitRepository: boolean;
}

export interface ParsedRemoteDirectoryListing {
  homeDirectory: string | null;
  errorCode: Exclude<RemotePathInspectionState, "ok"> | null;
  currentPath: string | null;
  isGitRepository: boolean;
  entries: Array<{
    name: string;
    isGitRepository: boolean;
  }>;
}

export interface VerifiedRemoteDirectory {
  host: string;
  user: string;
  port: number | null;
  alias: string | null;
  resolvedPath: string;
  homeDirectory: string | null;
  isGitRepository: boolean;
}

export interface RemoteSshExecResult {
  stdout: string;
  stderr: string;
}

export type RemoteSshExecFile = (
  file: string,
  args: readonly string[],
  options: {
    windowsHide: boolean;
    maxBuffer: number;
    timeout: number;
    env: NodeJS.ProcessEnv;
  }
) => Promise<RemoteSshExecResult>;

export interface RemoteSshServiceDeps {
  execFileAsync: RemoteSshExecFile;
  buildProcessEnv: (env: NodeJS.ProcessEnv) => NodeJS.ProcessEnv;
  findSshExecutable: () => Promise<string | null>;
  resolveRemotePayload: (payload: SshConnectionTargetPayload & { remotePath: string; connectionMode?: "mount" | "ssh" }) => Promise<{
    host: string;
    user?: string;
    port?: number | null;
    remotePath: string;
    alias?: string;
  }>;
  nowMs?: () => number;
  commandTimeoutMs?: number;
}
