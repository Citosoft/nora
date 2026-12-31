import type { ServerSetupOutcome, ServerSetupRequest, SshServerTarget } from "@shared/types/remote-access/remoteRuntimes.types";

export type ServerSetupState =
  | { status: "idle" }
  | { status: "working" }
  /** The server was reached, but Nora has to be installed there first. */
  | { status: "not-installed"; target: SshServerTarget }
  /** `note` is something the user should still do on the server. */
  | { status: "done"; note: string | null }
  | { status: "failed"; message: string };

export interface ServerSetupView {
  state: ServerSetupState;
  /** What is happening now, while working. */
  step: string;
  /** Answers null when it failed, which `state` explains. */
  run(request: ServerSetupRequest): Promise<ServerSetupOutcome | null>;
  fail(message: string): void;
  cancel(): void;
  reset(): void;
}
/** What is typed in the address fields. */
export interface ServerAddress { destination: string; port: string }
export interface ServerAddressFieldsProps {
  value: ServerAddress;
  disabled: boolean;
  help: string;
  onChange(value: ServerAddress): void;
}
export type AddedServer = Extract<ServerSetupOutcome, { status: "done" }>;
export interface ServerSetupFormProps {
  className?: string;
  /** The form must stay mounted while it is working. */
  onWorkingChange?(working: boolean): void;
  onAdded(server: AddedServer): void;
}
export interface ServerSetupProgressProps { step: string; onCancel(): void }
