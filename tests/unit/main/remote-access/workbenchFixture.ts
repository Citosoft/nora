import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { createWorkbenchFiles } from "@main/remote-access/workbench/files";
import { workbenchOperations } from "@main/remote-access/workbench/operations";
import { createWorkbenchTerminals } from "@main/remote-access/workbench/terminals";
import type { ShellHandlers } from "@main/types/remote-access/workbench.types";
import type { TerminalSize } from "@shared/types/remote-access/workbench.types";

export const git = (directory: string, ...args: string[]): string => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
  { cwd: directory, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** A real repository with one commit, a plain folder and a Nora workspace, as another device sees them. */
export function workbenchFixture(t: TestContext) {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "nora-workbench-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = (name: string): string => { const directory = path.join(root, name); execFileSync("mkdir", [directory]); return directory; };
  const repository = folder("repository");
  git(repository, "init", "-b", "main");
  git(repository, "config", "user.name", "Test");
  git(repository, "config", "user.email", "test@example.com");
  writeFileSync(path.join(repository, "readme.md"), "one\n");
  git(repository, "add", ".");
  git(repository, "commit", "-m", "First");
  const plain = folder("plain");
  const personal = folder("personal");
  const files = createWorkbenchFiles({ operations: workbenchOperations, workspaces: () => [{ id: "project", path: repository, personal: false },
    { id: "plain", path: plain, personal: false }, { id: "personal", path: personal, personal: true }] });
  const shells: { directory: string; size: TerminalSize; handlers: ShellHandlers; typed: string[]; killed: boolean }[] = [];
  const terminals = createWorkbenchTerminals({ nextId: randomUUID, checkout: files.checkout, startShell(directory, size, handlers) {
    const shell = { directory, size, handlers, typed: [] as string[], killed: false };
    shells.push(shell);
    return { write: (data) => { shell.typed.push(data); }, resize: (next) => { shell.size = next; }, kill: () => { shell.killed = true; } };
  } });
  return { root, repository, plain, files, terminals, shells };
}
