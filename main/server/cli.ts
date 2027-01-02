#!/usr/bin/env node
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { text } from "node:stream/consumers";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import type { ServerStatus } from "@main/types/server/control.types";
import { assertNotRunning, openControlSocket, sendControl } from "./controlSocket";
import { openServerHost } from "./host";
import { DEFAULT_CONTROL_PLANE_URL } from "@shared/remote-access/constants";
import { serverLinkSchema } from "@shared/remote-access/serverLink";
import { pair } from "./pair";
import { controlSocketPath, defaultServerDirectory, executionDatabasePath } from "./paths";
import { countActiveRuns, waitIdle } from "./waitIdle";

const USAGE = `Usage: nora-runtime <command> [--home <folder>]

  serve              Run the Nora server in the foreground
  status             Show whether the server is running, linked and connected
  add-project <dir>  Offer a folder on this machine as a workspace
  link               Link this server to an account (run by the Nora desktop app)
  pair               Join an account with a setup code from Nora, read from the input
  unlink             Disconnect this server from its account
  identity           Print which server this is (run by the Nora desktop app before an update)
  wait-idle          Wait until no agent is working (run by the installer before an update)`;
const IDLE_CHECK_MS = 2_000;

const packageSchema = z.object({ version: z.string().min(1) });
/** Compiled to `dist/main/server`, three folders below the package. */
const readVersion = (): string => packageSchema.parse(JSON.parse(readFileSync(path.join(__dirname, "..", "..", "..", "package.json"), "utf8"))).version;

async function serve(directory: string): Promise<void> {
  // Everything the server writes, including agents' files in its own folders, stays private to its user by default.
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await assertNotRunning(controlSocketPath(directory));
  const version = readVersion();
  const host = await openServerHost({ directory, version });
  const control = await openControlSocket(controlSocketPath(directory), host.handlers);
  let stopping = false;
  const stop = (): void => {
    if (stopping) return;
    stopping = true;
    void Promise.allSettled([control.close(), host.shutdown()]).then((results) => {
      for (const result of results) if (result.status === "rejected") console.error("Shutdown:", result.reason);
      process.exit(results.some((result) => result.status === "rejected") ? 1 : 0);
    });
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  console.log(`Nora server ${version} is running in ${directory}`);
  await host.start();
}

/** Stdout and stdin carry the exchange with the desktop, so nothing else may be printed here. */
async function link(socket: string): Promise<void> {
  process.stdout.write(`${JSON.stringify(await sendControl(socket, { kind: "offer" }))}\n`);
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    await sendControl(socket, { kind: "link", link: serverLinkSchema.parse(JSON.parse(line)) });
    process.stdout.write(`${JSON.stringify({ linked: true })}\n`);
    lines.close();
    return;
  }
  throw new Error("The desktop closed the connection before the server was linked.");
}

/** Run by `scripts/server/setup.sh`, which shows the last line printed here when it fails. */
async function joinAccount(socket: string, service: string): Promise<void> {
  const { name } = await pair({ service, code: await text(process.stdin), fetch, offer: () => sendControl(socket, { kind: "offer" }),
    link: (link) => sendControl(socket, { kind: "link", link }) });
  console.log(`${name} is on your account.`);
}

/** With `whileOpen`, the desktop holds the input open for as long as it still wants the update. */
async function waitUntilIdle(directory: string, whileOpen: boolean): Promise<void> {
  const cancel = new AbortController();
  if (whileOpen) process.stdin.once("end", () => cancel.abort()).once("error", () => cancel.abort()).resume();
  const databasePath = executionDatabasePath(path.join(directory, "state"));
  try {
    await waitIdle({ count: () => countActiveRuns(databasePath), signal: cancel.signal,
      delay: () => sleep(IDLE_CHECK_MS, undefined, { signal: cancel.signal }).catch(() => undefined),
      onWaiting: (working) => console.log(`[waiting] Waiting for ${working} ${working === 1 ? "agent" : "agents"} to finish`) });
  } finally { process.stdin.destroy(); }
}

function describe(status: ServerStatus): string {
  const connection = !status.connection ? "Not linked"
    : status.connection.status === "error" ? `Not connected: ${status.connection.message}` : `Linked, ${status.connection.status}`;
  return [`Nora server ${status.version} in ${status.directory}`, `Connection: ${connection}`,
    `Agents: ${status.agents.join(", ") || "none installed"}`,
    `Workspaces:${status.workspaces.map(({ name, path: folder }) => `\n  ${name}  ${folder}`).join("") || " none"}`].join("\n");
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { home: { type: "string" }, help: { type: "boolean", short: "h" }, "while-open": { type: "boolean" }, service: { type: "string" } } });
  const [command, argument] = positionals;
  const directory = path.resolve(values.home ?? defaultServerDirectory());
  const socket = controlSocketPath(directory);
  if (values.help || !command) { console.log(USAGE); return; }
  switch (command) {
    case "serve": return serve(directory);
    case "status": console.log(describe(await sendControl(socket, { kind: "status" }))); return;
    case "identity": console.log(JSON.stringify(await sendControl(socket, { kind: "identity" }))); return;
    case "link": return link(socket);
    case "pair": return joinAccount(socket, values.service ?? DEFAULT_CONTROL_PLANE_URL);
    case "wait-idle": return waitUntilIdle(directory, values["while-open"] ?? false);
    case "unlink": await sendControl(socket, { kind: "unlink" }); console.log("This server is unlinked. Remove it from Settings → Devices in Nora as well."); return;
    case "add-project": {
      if (!argument) throw new Error("Name the folder to add.");
      const added = await sendControl(socket, { kind: "add-project", path: path.resolve(argument) });
      console.log(`Added ${added.name} (${added.path})`);
      return;
    }
    default: throw new Error(`Unknown command: ${command}\n\n${USAGE}`);
  }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
