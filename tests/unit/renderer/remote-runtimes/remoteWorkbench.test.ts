import assert from "node:assert/strict";
import test from "node:test";
import { computerFeatures } from "@/components/app/logic/remote-runtimes/features";
import { isEdited } from "@/components/app/logic/remote-workbench/documents";
import { threadCheckout } from "@/components/app/logic/remote-workbench/followThreads";
import { createRemoteWorkbench } from "@/components/app/logic/remote-workbench/store";
import { remoteToolTabs } from "@/components/app/logic/remote-workbench/tabs";
import { parseRemoteTerminalSession, remoteTerminalSessionId } from "@/components/app/logic/remote-workbench/terminalSessions";
import type { WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";

const TERMINAL = "0b3f3c2e-7d0a-4c39-9d58-0f6f5f3f8a11";
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** A computer whose files are kept in memory; `hold` makes the next answers wait. */
function computer() {
  const files = new Map([["a.ts", "one"], ["b.ts", "two"]]);
  const requests: WorkbenchRequest[] = [];
  const released: string[] = [];
  let gate: Promise<void> = Promise.resolve();
  let failure: string | null = null;
  const answer = (request: WorkbenchRequest): WorkbenchResponse => {
    switch (request.kind) {
      case "files": return { kind: "files", paths: [...files.keys(), ...(request.checkoutPath ? ["worktree.ts"] : [])], directories: [], truncated: false };
      case "changes": return { kind: "changes", changes: { git: null, files: [], truncated: false } };
      case "read-file": { const text = files.get(request.path) ?? ""; return { kind: "file", content: { kind: "text", text, version: `v:${text}` } }; }
      case "write-file": {
        const current = files.get(request.path);
        if ((current === undefined ? null : `v:${current}`) !== request.version) throw new Error("It changed on that computer.");
        files.set(request.path, request.text);
        return { kind: "saved", version: `v:${request.text}` };
      }
      case "move-file": files.set(request.toPath, files.get(request.path) ?? ""); files.delete(request.path); return { kind: "done" };
      case "diff": return { kind: "diff", diff: `diff of ${request.path}` };
      case "commit-files": return { kind: "commit-files", files: [{ path: "a.ts", status: "modified", additions: 1, deletions: 0 }] };
      case "open-terminal": return { kind: "terminal", terminal: { id: TERMINAL, name: "Terminal 1", directory: "/srv", exitCode: null } };
      case "terminals": case "close-terminal": return { kind: "terminals", terminals: [] };
      default: return { kind: "done" };
    }
  };
  const workbench = createRemoteWorkbench({ releaseTerminal: (id) => released.push(id), async request(request) {
    requests.push(request);
    const waiting = gate;
    const message = failure;
    await waiting;
    if (message) throw new Error(message);
    return answer(request);
  } });
  return { workbench, files, requests, released, bench: () => workbench.snapshot("project"),
    hold() { let open = (): void => {}; gate = new Promise((resolve) => { open = resolve; }); return () => { gate = Promise.resolve(); open(); }; },
    fail(message: string | null) { failure = message; } };
}
const document = (bench: ReturnType<ReturnType<typeof computer>["bench"]>) => {
  const found = bench.documents.find((entry) => entry.id === bench.activeDocumentId);
  if (found?.kind !== "file") throw new Error("No file open");
  return found;
};

test("a file is opened, edited and saved, and its own save is not a conflict", async () => {
  const { workbench, files, bench } = computer();
  workbench.openFile("project", "a.ts");
  assert.equal(bench().tool, "files");
  await flush();
  assert.equal(document(bench()).draft, "one");
  workbench.editFile("project", document(bench()).id, "one!");
  assert.ok(isEdited(document(bench())));
  await workbench.saveFile("project", document(bench()).id, "one!!");
  assert.equal(files.get("a.ts"), "one!!");
  assert.ok(!isEdited(document(bench())));
  await workbench.saveFile("project", document(bench()).id, "again");
  assert.equal(files.get("a.ts"), "again");
});

test("a change made on the computer shows here, unless it would replace edits", async () => {
  const { workbench, files, bench } = computer();
  workbench.openFile("project", "a.ts");
  await flush();
  files.set("a.ts", "changed there");
  await workbench.refreshDocument("project");
  assert.equal(document(bench()).draft, "changed there");
  workbench.editFile("project", document(bench()).id, "mine");
  files.set("a.ts", "changed again");
  await workbench.refreshDocument("project");
  await workbench.saveFile("project", document(bench()).id, "mine");
  assert.equal(files.get("a.ts"), "changed again");
  assert.deepEqual([document(bench()).draft, document(bench()).error], ["mine", "It changed on that computer."]);
  await workbench.reloadFile("project", document(bench()).id);
  assert.deepEqual([document(bench()).draft, document(bench()).error], ["changed again", null]);
});

test("typing while a save is under way is kept", async () => {
  const { workbench, files, bench, hold } = computer();
  workbench.openFile("project", "a.ts");
  await flush();
  const { id } = document(bench());
  const release = hold();
  const saving = workbench.saveFile("project", id, "saved");
  workbench.editFile("project", id, "saved and more");
  release();
  await saving;
  assert.equal(files.get("a.ts"), "saved");
  assert.ok(isEdited(document(bench())) && document(bench()).draft === "saved and more");
});

test("following another checkout never shows the last one's files", async () => {
  const { workbench, bench, hold } = computer();
  const release = hold();
  const old = workbench.refreshTree("project");
  workbench.follow("project", "/srv/worktree");
  assert.equal(bench().tree.value, null);
  release();
  await old;
  await flush();
  assert.ok(bench().tree.value?.paths.includes("worktree.ts"));
  assert.equal(workbench.snapshot("other").tree.value, null);
});

test("closing and renaming keep a sensible document on screen", async () => {
  const { workbench, bench } = computer();
  workbench.openFile("project", "a.ts");
  workbench.openFile("project", "b.ts");
  await flush();
  await workbench.renameFile("project", "b.ts", "c.ts");
  assert.equal(document(bench()).path, "c.ts");
  assert.deepEqual(remoteToolTabs(bench(), "files").tabs.map((tab) => tab.name), ["a.ts", "c.ts"]);
  workbench.closeDocument("project", document(bench()).id);
  assert.equal(document(bench()).path, "a.ts");
});

test("a commit's diffs are its own, and a failed Git action says why without losing the changes", async () => {
  const { workbench, requests, bench, fail } = computer();
  const entry = { hash: "a".repeat(40), shortHash: "aaaaaaa", subject: "First", author: "Test", authoredAt: "2026-12-29T00:00:00Z" };
  await workbench.inspectCommit("project", entry);
  const [file] = bench().commit?.files ?? [];
  workbench.openDiff("project", file);
  await flush();
  assert.deepEqual(requests.filter((request) => request.kind === "diff").map((request) => request.commit), [entry.hash]);
  await workbench.refreshChanges("project");
  fail("rejected: fetch first");
  assert.equal(await workbench.push("project"), false);
  assert.deepEqual([bench().gitError, bench().gitAction, bench().changes.value !== null], ["rejected: fetch first", null, true]);
});

test("an open uncommitted diff is read again after a commit", async () => {
  const { workbench, requests } = computer();
  workbench.openDiff("project", { path: "a.ts", status: "modified", additions: 1, deletions: 0 });
  await flush();
  const diffs = (): number => requests.filter((request) => request.kind === "diff").length;
  assert.equal(diffs(), 1);
  assert.equal(await workbench.commitChanges("project", "Done", ["a.ts"]), true);
  await flush();
  assert.equal(diffs(), 2);
});

test("terminals open, are selected and are let go of when closed", async () => {
  const { workbench, released, bench } = computer();
  await workbench.openTerminal("project");
  assert.deepEqual([bench().tool, bench().activeTerminalId], ["terminals", TERMINAL]);
  await workbench.closeTerminal("project", TERMINAL);
  assert.deepEqual([bench().activeTerminalId, released], [null, [TERMINAL]]);
  assert.deepEqual(parseRemoteTerminalSession(remoteTerminalSessionId("server-0000-0001", TERMINAL)), { runtimeId: "server-0000-0001", terminalId: TERMINAL });
  assert.equal(parseRemoteTerminalSession(TERMINAL), null);
});

test("only what a computer offers is shown, and never this computer's in its place", () => {
  const host = (files: boolean, terminals: boolean) => ({ runtime: { runtimeId: "server-0000-0001", name: "daryl", environment: "server" as const, sharesName: false,
    connection: { status: "online" as const }, version: "9.0.0", update: null, canUninstall: false, offers: { files, terminals, bots: false, routines: false, software: false } } });
  assert.deepEqual(computerFeatures(host(false, false), "developer"), { tools: [], changes: false, terminalDock: false });
  assert.deepEqual(computerFeatures(host(true, false), "developer"), { tools: ["files"], changes: true, terminalDock: false });
  assert.deepEqual(computerFeatures(host(true, true), "developer").tools, ["files", "terminals"]);
  assert.deepEqual(computerFeatures(host(true, true), "work").tools, []);
});

test("without a thread on screen the workspace's own folder is used", () => {
  type State = Parameters<typeof threadCheckout>[0];
  const state = { layout: { documents: [], activeId: null, focusedWorkspaceId: "project" }, summaries: [], boot: { workspaces: [] } } as unknown as State;
  assert.equal(threadCheckout(state), null);
});
