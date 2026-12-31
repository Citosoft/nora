import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { buildSshBaseArgs } from "@main/helpers/remoteSsh";
import { buildProcessEnv } from "@main/processEnv";
import type { OpenSshCommand } from "@main/types/remote-runtimes/serverSetup.types";

/** What a shell answers when the command does not exist, and what ssh answers when it could not connect. */
const NOT_FOUND = 127;
const SSH_FAILED = 255;
/** GNU tar ends with this whatever went wrong; the reason is on the line before. */
const TAR_SUMMARY = /^tar: (Exiting with failure status|Error is not recoverable)/;

/** Nora has never been installed there, as opposed to being installed but not answering. */
export class ServerNotInstalledError extends Error {}

export function sshExitError(destination: string, code: number | null, stderr: string): Error {
  if (code === NOT_FOUND) return new ServerNotInstalledError(`Nora is not installed on ${destination}.`);
  const detail = stderr.trim().split(/\r?\n/).filter((line) => !TAR_SUMMARY.test(line)).at(-1)?.replace(/^nora-server: /, "").slice(0, 300);
  if (code === SSH_FAILED) return new Error(`Nora could not connect to ${destination} over SSH${detail ? `: ${detail}` : "."}`);
  return new Error(detail || `${destination} ended the connection before it was finished.`);
}

/** Uses the system's `ssh`, so the user's own keys, agent and config apply. It never prompts for a password. */
export const openSshCommand: OpenSshCommand = ({ destination, port }, command, signal) => {
  const child = spawn("ssh", ["-T", "-o", "ServerAliveInterval=15", ...buildSshBaseArgs({ port }), "--", destination, command],
    { env: buildProcessEnv(process.env), signal, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr = (stderr + String(chunk)).slice(-4096); });
  // A server that exits early is reported by its exit, not by the write that then fails.
  child.stdin.on("error", () => undefined);
  const ended = new Promise<number | null>((resolve, reject) => {
    child.once("error", (error) => reject(new Error(error.name === "AbortError" ? `${destination} did not answer in time.` : "SSH could not be started on this computer.")));
    child.once("close", resolve);
  });
  ended.catch(() => undefined);
  return {
    lines: createInterface({ input: child.stdout })[Symbol.asyncIterator](),
    write: (data) => { child.stdin.write(data); },
    async finished() {
      const code = await ended;
      if (code !== 0) throw sshExitError(destination, code, stderr);
    },
    close: () => { child.stdin.end(); child.kill(); }
  };
};
