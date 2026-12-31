export interface SshConfigHost {
  alias: string;
  hostname: string | null;
  user: string | null;
  port: number | null;
  identityFile: string | null;
}

export interface RemoteMountSupport {
  supported: boolean;
  provider: "sshfs-win" | "sshfs" | null;
  reason: string | null;
  installHint: string | null;
  canAutoInstall: boolean;
  bootstrapScript: string | null;
}

export interface DirectSshSupport {
  supported: boolean;
  reason: string | null;
}

export interface ActiveRemoteMount {
  remote: string;
  localMount: string | null;
  host: string | null;
  user: string | null;
  port: number | null;
  remotePath: string | null;
  alias?: string | null;
}

export interface RemoteConnectionOptions {
  support: RemoteMountSupport;
  directSsh: DirectSshSupport;
  hosts: SshConfigHost[];
  activeMounts: ActiveRemoteMount[];
}

export interface SshConnectionTargetPayload {
  host: string;
  user?: string;
  port?: number | null;
  remotePath?: string;
  alias?: string;
}

export interface TestSshConnectionResult {
  ok: boolean;
  resolvedHost: string;
  resolvedUser: string | null;
  resolvedPort: number | null;
  homeDirectory: string | null;
  resolvedPath: string | null;
  pathExists: boolean;
  isDirectory: boolean;
  isGitRepository: boolean;
  latencyMs: number;
  message: string;
  error: string | null;
}

export interface RemoteDirectoryEntry {
  name: string;
  path: string;
  isGitRepository: boolean;
  isHidden: boolean;
}

export interface ListRemoteDirectoriesPayload extends SshConnectionTargetPayload {
  path?: string;
}

export interface ListRemoteDirectoriesResult {
  currentPath: string;
  parentPath: string | null;
  homeDirectory: string | null;
  isGitRepository: boolean;
  entries: RemoteDirectoryEntry[];
}
