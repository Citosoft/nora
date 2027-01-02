import type { AccountSession } from "@main/types/account/session.types";
import type { ServerDescription } from "@shared/types/remote-access/serverLink.types";
import type { ServerSetupOutcome, ServerSetupRequest, SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";
import type { ServerLinker } from "./linkServer.types";

/** A command running on a server over SSH. */
export interface SshCommand {
  /** What it prints, line by line; ends when the command does. */
  lines: AsyncIterator<string, unknown>;
  write(data: string | Uint8Array): void;
  /** Resolves once the command succeeds; rejects with a message for the user. */
  finished(): Promise<void>;
  close(): void;
}
export type OpenSshCommand = (target: SshServerTarget, command: string, signal: AbortSignal) => SshCommand;

export interface ServerInstallerDeps {
  /** The packed server that matches this app; rejects with a message for the user when this build has none. */
  readPackage(): Promise<Uint8Array>;
  open: OpenSshCommand;
}
export type ServerInstaller = (target: SshServerTarget, onStep: (step: string) => void, signal: AbortSignal) => Promise<{
  /** Something the user should still do on the server. */
  note: string | null;
}>;

export interface ServerAddresses {
  get(runtimeId: string): SshServerTarget | null;
  set(runtimeId: string, target: SshServerTarget): Promise<void>;
}

export type DescribeServer = (target: SshServerTarget, signal: AbortSignal) => Promise<ServerDescription>;

export type UnlinkServer = (target: SshServerTarget, signal: AbortSignal) => Promise<void>;

/** Removes Nora from a server and leaves the threads, settings and workspaces there. */
export type UninstallServer = (target: SshServerTarget, signal: AbortSignal) => Promise<void>;

/** What setting up a server needs from the outside. */
export interface ServerSetupPorts {
  link: ServerLinker;
  /** Asks an installed, running server which one it is. */
  describe: DescribeServer;
  unlink: UnlinkServer;
  uninstall: UninstallServer;
  install: ServerInstaller;
  addresses: ServerAddresses;
}
export interface ServerSetupDeps extends ServerSetupPorts {
  /** Whether a server is on the account already. */
  isListed(runtimeId: string): boolean;
  /** Called whenever the current step changes. */
  onChanged(): void;
}
export interface ServerSetup {
  /** What is happening now; null while no server is being set up. */
  step(): string | null;
  /** Rejects with a message for the user. `session` ends it when the account signs out. */
  run(account: AccountSession, request: ServerSetupRequest, session: AbortSignal): Promise<ServerSetupOutcome>;
  cancel(): void;
  /** Uninstalls Nora from a server this computer has the address of; rejects with a message for the user. */
  uninstall(runtimeId: string, signal: AbortSignal): Promise<void>;
  /** Tells a server just taken off the account to forget it, where this computer can reach it over SSH; never rejects. */
  release(runtimeId: string, signal: AbortSignal): Promise<void>;
}
