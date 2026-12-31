import assert from "node:assert/strict";
import test from "node:test";
import { splitInput } from "@main/remote-runtimes/terminals";
import type { RemoteTerminal } from "@shared/types/remote-access/workbench.types";
import { workbenchFixture } from "../remote-access/workbenchFixture";
import { connectedDesktop, remoteComputer, until } from "./remoteFixture";

const SERVER = "server-0000-0001";

async function openTerminal(t: Parameters<typeof workbenchFixture>[0]) {
  const { files, terminals, shells } = workbenchFixture(t);
  const computer = await remoteComputer(t, SERVER, "daryl", { files, terminals });
  const desktop = connectedDesktop(t, [computer]);
  await desktop.service.refresh();
  await until(() => desktop.service.view().runtimes[0]?.connection.status === "online", "the server");
  const endpoint = desktop.service.endpoint(SERVER);
  const live = desktop.service.terminals(SERVER);
  if (!endpoint || !live) throw new Error("Not connected");
  const opened = await endpoint.workbench({ kind: "open-terminal", workspaceId: "project", checkoutPath: null, columns: 80, rows: 24 });
  if (opened.kind !== "terminal") throw new Error("Not opened");
  const { id }: RemoteTerminal = opened.terminal;
  const shown = (): string => desktop.terminalUpdates.flatMap(({ event }) => event.kind === "output" ? [event.data] : []).join("");
  const count = (kind: string): number => desktop.terminalUpdates.filter(({ event }) => event.kind === kind).length;
  return { desktop, endpoint, live, id, shell: shells[0], shown, count };
}

test("a terminal on another computer is typed into, resized and followed live", async (t) => {
  const { live, id, shell, shown, count } = await openTerminal(t);
  shell.handlers.onData("before\r\n");
  assert.equal(live.watch(id), "");
  await until(() => shown().includes("before"), "earlier output");
  live.input(id, "ls\r");
  live.resize(id, { columns: 100, rows: 30 });
  await until(() => shell.typed.join("") === "ls\r" && shell.size.columns === 100, "input and size");
  shell.handlers.onData("file.txt\r\n");
  await until(() => shown().endsWith("file.txt\r\n"), "new output");
  assert.equal(live.watch(id), "before\r\nfile.txt\r\n");
  shell.handlers.onData("bye");
  shell.handlers.onExit(3);
  await until(() => count("exit") === 1, "the exit");
  assert.ok(shown().endsWith("bye"));
});

test("a dropped connection resumes without repeating or losing output", async (t) => {
  const { desktop, live, id, shell, shown, count } = await openTerminal(t);
  live.watch(id);
  shell.handlers.onData("one ");
  await until(() => shown() === "one ", "the first output");
  desktop.terminalSockets[0].close(1000);
  await until(() => count("reconnecting") === 1, "the drop");
  shell.handlers.onData("two ");
  await until(() => shown() === "one two ", "the missed output");
  assert.equal(count("connected"), 2);
});

test("output that no longer fits replaces what is shown", async (t) => {
  const { live, id, shell, shown } = await openTerminal(t);
  shell.handlers.onData("a".repeat(400_000));
  shell.handlers.onData("end");
  live.watch(id);
  await until(() => shown().endsWith("end"), "the output");
  assert.ok(shown().startsWith("\u001bca") && shown().length < 300_000);
});

test("closing a terminal ends its shell and tells whoever is watching", async (t) => {
  const { endpoint, live, id, shell, count } = await openTerminal(t);
  live.watch(id);
  await until(() => count("connected") === 1, "the connection");
  assert.deepEqual(await endpoint.workbench({ kind: "close-terminal", workspaceId: "project", terminalId: id }), { kind: "terminals", terminals: [] });
  assert.equal(shell.killed, true);
  await until(() => count("missing") === 1, "the news");
});

test("long input is split without breaking a character", () => {
  assert.deepEqual(splitInput("ab😀c", 3), ["ab", "😀c"]);
  assert.equal(splitInput("😀".repeat(900)).join(""), "😀".repeat(900));
});
