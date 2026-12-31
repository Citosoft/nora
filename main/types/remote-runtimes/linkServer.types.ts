import type { AccountSession } from "@main/types/account/session.types";
import type { RemoteControlPlane } from "@main/types/remote-access/controlPlane.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";

/** A running `nora-runtime link` on the server. */
export interface LinkPipe {
  /** The next line it prints; rejects with a message for the user if it ends first. */
  readLine(): Promise<string>;
  writeLine(line: string): void;
  close(): void;
}
export type OpenLinkPipe = (target: SshServerTarget, signal: AbortSignal) => LinkPipe;
export interface ServerLinkerDeps {
  open: OpenLinkPipe;
  control: Pick<RemoteControlPlane, "provision" | "remove">;
  /** Account service whose keys verify this account's devices; null while sign-in is not configured. */
  issuer(): string | null;
  /** Given to a server that has none, so threads can start on it. */
  role(): RoleSelection;
}
/** Registers a server to the account, hands it its connection and answers its ID; rejects with a message for the user. */
export type ServerLinker = (session: AccountSession, target: SshServerTarget, signal: AbortSignal) => Promise<string>;
