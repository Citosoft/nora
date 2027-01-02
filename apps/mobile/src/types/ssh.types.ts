export interface SshHost {
  host: string;
  port: number;
  username: string;
}
export type SshSecret =
  | { kind: "password"; password: string }
  | { kind: "key"; privateKey: string; passphrase: string | null };

export type SshProblem = "refused-login" | "unreadable-key" | "unreachable" | "timed-out" | "rejected-fingerprint" | "cancelled" | "unsupported" | "lost";

export interface SshOpenOptions extends SshHost {
  secret: SshSecret;
  /** Asked once, before anything secret is sent. Answers at once: a person would take longer than servers wait for a login. */
  trustFingerprint(fingerprint: string): boolean;
  signal: AbortSignal;
}
export interface SshResult {
  stdout: string;
  stderr: string;
  /** Null when the connection ended first. */
  exitCode: number | null;
}
export interface SshConversation {
  /** Everything shown so far. */
  onOutput(text: string, type: (input: string) => void): void;
}
/** One open connection. Nothing about it is kept once it closes. */
export interface SshConnection {
  /** `input` goes to the command's standard input, so it never shows in the server's process list. */
  run(command: string, input?: string): Promise<SshResult>;
  /** Runs a command in a terminal, for the ones that only ask questions there. */
  converse(command: string, conversation: SshConversation): Promise<number | null>;
  close(): void;
}
export interface SshClient {
  open(options: SshOpenOptions): Promise<SshConnection>;
}
