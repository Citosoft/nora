import type { PresetRoleId, RoleSelection } from "@shared/types/personalization/roles.types";
import type { ServerDescription } from "@shared/types/remote-access/serverLink.types";
import type { ServerSetupStep } from "@shared/types/remote-access/serverSetup.types";
import type { DirectoryClient } from "./directoryClient.types";
import type { SshClient, SshHost, SshSecret } from "./ssh.types";

export interface ServerLogin extends SshHost {
  secret: SshSecret;
}
export type ServerAddress = { ok: true; host: string; port: number; username: string | null } | { ok: false; message: string };

export interface ServerForm {
  address: string;
  username: string;
  secretKind: SshSecret["kind"];
  password: string;
  privateKey: string;
  passphrase: string;
  role: PresetRoleId;
}
export type ServerFormResult = { ok: true; login: ServerLogin } | { ok: false; field: "address" | "secret"; message: string };

/** What the person types into a terminal on the server, where the app cannot connect by itself. */
export interface ManualInstall {
  command: string;
  code: string;
}
/** What the setup script found on a machine. */
export interface ServerCheck {
  /** Set when Nora is already installed and running there. */
  server: ServerDescription | null;
  /** The account that has to be allowed to keep programs running after it signs out. */
  lingerUser: string | null;
}

export type AddServerState =
  | { status: "details"; problem: string | null }
  | { status: "connecting"; host: string }
  | { status: "fingerprint"; host: string; fingerprint: string }
  /** The server insists on a new password before it lets anyone in, as new ones often do. */
  | { status: "new-password"; problem: string | null }
  /** Needed once for `sudo`, when signing in with a key. */
  | { status: "account-password"; username: string; problem: string | null }
  /** From here on the server carries on by itself. `manual` is set while the person still has to run the command. */
  | { status: "installing"; step: ServerSetupStep | "linking" | null; manual: ManualInstall | null; offline: boolean }
  | { status: "linked"; installationId: string; name: string; already: boolean }
  | { status: "failed"; message: string };

export interface AddServerDeps {
  /** Null where the app cannot open SSH connections. */
  ssh: SshClient | null;
  directory: Pick<DirectoryClient, "list" | "startServerSetup" | "readServerSetup" | "cancelServerSetup">;
  userId: string;
  serviceUrl: string;
  releasesUrl: string;
  wait(delayMs: number): Promise<void>;
}
/** Adds a server to the account. Outlives the screen, so the person can look elsewhere while it installs. */
export interface AddServer {
  /** False where the person runs a command on the server instead. */
  readonly connects: boolean;
  getSnapshot(): AddServerState;
  subscribe(listener: () => void): () => void;
  connect(login: ServerLogin, role: RoleSelection): Promise<void>;
  /** Issues a command and code to use on the server. */
  startManually(role: RoleSelection): Promise<void>;
  trustFingerprint(): Promise<void>;
  setNewPassword(password: string): Promise<void>;
  giveAccountPassword(password: string): Promise<void>;
  /** Stops at any point, including on the server. */
  cancel(): Promise<void>;
  /** Forgets everything here and returns to the first step; a server already installing carries on. */
  reset(): void;
}
