import type { SshAuth, SshConnection as NativeConnection, SshShellOptions } from "@osuki-dev/react-native-ssh";
import type { SshClient, SshConnection, SshProblem, SshSecret } from "@/types/ssh.types";
import { SshFailure } from "@/server-setup/sshFailure";

const CONNECT_TIMEOUT_MS = 20_000;

/** Loaded on first use: its native half is missing on 32-bit Android, where importing it fails. */
const load = () => import("@osuki-dev/react-native-ssh").catch((cause: unknown) => { throw new SshFailure("unsupported", { cause }); });

const authOf = (secret: SshSecret): SshAuth => secret.kind === "password" ? { type: "password", password: secret.password }
  : { type: "privateKey", privateKey: secret.privateKey, ...(secret.passphrase ? { passphrase: secret.passphrase } : {}) };

function problemOf(code: string): SshProblem {
  switch (code) {
    case "AUTH_FAILED": return "refused-login";
    case "HOST_KEY_REJECTED": return "rejected-fingerprint";
    case "CANCELLED": return "cancelled";
    case "TIMEOUT": return "timed-out";
    case "CONNECT": return "unreachable";
    default: return code.startsWith("KEY") ? "unreadable-key" : "lost";
  }
}

/** Runs one command on its own channel. Bytes are decoded together, since a character can be split between two packets. */
async function runShell(connection: NativeConnection, options: SshShellOptions, onData: (data: ArrayBuffer) => void, onStderr: (data: ArrayBuffer) => void,
  onOpen: (type: (input: string) => void, end: () => void) => void): Promise<number | null> {
  return new Promise((resolve, reject) => {
    connection.openShell(options, { onData, onStderr, onClosed: (exitCode) => resolve(exitCode ?? null) })
      .then((shell) => onOpen((input) => shell.write(input), () => shell.sendEof()))
      .catch((cause: unknown) => reject(new SshFailure("lost", { cause })));
  });
}

function textCollector(): { add(data: ArrayBuffer): void; text(): string } {
  const chunks: Uint8Array[] = [];
  return {
    // Copied, because the buffer belongs to native memory.
    add: (data) => { chunks.push(new Uint8Array(data.slice(0))); },
    text() {
      const all = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
      chunks.reduce((offset, chunk) => { all.set(chunk, offset); return offset + chunk.length; }, 0);
      return new TextDecoder().decode(all);
    }
  };
}

const connectionOf = (connection: NativeConnection): SshConnection => ({
  async run(command, input = "") {
    const stdout = textCollector();
    const stderr = textCollector();
    const exitCode = await runShell(connection, { term: "", command }, stdout.add, stderr.add, (type, end) => { if (input) type(input); end(); });
    return { stdout: stdout.text(), stderr: stderr.text(), exitCode };
  },
  converse(command, { onOutput }) {
    const output = textCollector();
    let write: ((input: string) => void) | null = null;
    // The first output can arrive before the shell is handed over.
    const tell = (): void => { if (write) onOutput(output.text(), write); };
    return runShell(connection, { command }, (data) => { output.add(data); tell(); }, () => undefined, (type) => { write = type; tell(); });
  },
  close() { connection.disconnect().catch(() => undefined); }
});

export const ssh: SshClient | null = {
  async open({ host, port, username, secret, trustFingerprint, signal }) {
    const { connect, SshError } = await load();
    try {
      return connectionOf(await connect({ host, port, username, auth: authOf(secret), signal, connectTimeoutMs: CONNECT_TIMEOUT_MS,
        verifyHostKey: ({ fingerprint }) => trustFingerprint(fingerprint) }));
    } catch (cause) {
      throw new SshFailure(cause instanceof SshError ? problemOf(cause.code) : "lost", { cause });
    }
  }
};
