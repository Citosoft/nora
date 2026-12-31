import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { commandLaunch } from "@main/helpers/commandLaunch";
import { buildProcessEnv } from "@main/processEnv";
import type { UpdateCommand } from "@main/types/software-updates/service.types";

const UPDATE_TIMEOUT_MS = 10 * 60_000;
/** How long the rest of its output may take to arrive once it has ended. */
const OUTPUT_GRACE_MS = 1_000;
const OUTPUT_KEPT = 8_000;
const MESSAGE_MAX = 300;

/** The most telling line an installer left: its first error, or else its last word. */
export function describeUpdateOutput(output: string): string | null {
  const lines = stripVTControlCharacters(output).split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean);
  const line = lines.find((entry) => /\berr(or|!)/i.test(entry) && !/^npm (error|err!) code\b/i.test(entry)) ?? lines.at(-1);
  // The row is already shown as an error.
  return line ? line.replace(/^error:\s+(?=\S)/i, "").slice(0, MESSAGE_MAX) : null;
}

/** Runs an updater with nobody to answer it, and rejects with what it said when it fails. */
export function runUpdateCommand({ executable, args, binDirectory }: UpdateCommand, timeoutMs = UPDATE_TIMEOUT_MS): Promise<void> {
  const launch = commandLaunch(executable, args);
  const env = buildProcessEnv(process.env);
  // Added last, because building the usual path puts Nora's own candidates first.
  if (binDirectory) for (const key of ["PATH", "Path"]) if (env[key] !== undefined) env[key] = `${binDirectory}${path.delimiter}${env[key]}`;
  return new Promise((resolve, reject) => {
    const child = spawn(launch.command, launch.args, { cwd: os.homedir(), env: { ...env, CI: "1", NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true, windowsVerbatimArguments: launch.windowsVerbatimArguments });
    let output = "";
    let timedOut = false;
    const keep = (chunk: Buffer): void => { output = (output + chunk.toString()).slice(-OUTPUT_KEPT); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.on("error", (error) => { clearTimeout(timer); reject(new Error(`Its updater could not be started: ${error.message}`.slice(0, MESSAGE_MAX))); });
    const finish = (code: number | null): void => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(timedOut ? "Its updater took too long and was stopped." : describeUpdateOutput(output) ?? "Its updater failed without saying why."));
    };
    child.on("close", finish);
    // Something it left running can hold its output open for good.
    child.on("exit", (code) => { setTimeout(() => finish(code), OUTPUT_GRACE_MS).unref(); });
  });
}
