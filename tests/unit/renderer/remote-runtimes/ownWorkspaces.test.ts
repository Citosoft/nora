import assert from "node:assert/strict";
import test from "node:test";
import { listedWorkspaces, namePersonalAfterComputer, startingWorkspaceId, startingWorkspaces } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import { threadBoot } from "../threadWorkspaceFixtures";

const [example] = threadBoot.workspaces;
const personal: NativeWorkspace = { ...example, id: "personal", name: "Personal", kind: "personal" };
const site: NativeWorkspace = { ...example, id: "site", name: "Site", kind: "repository" };
const notes: NativeWorkspace = { ...example, id: "notes", name: "Notes", kind: "folder" };
const ids = (workspaces: readonly NativeWorkspace[]) => workspaces.map(({ id }) => id);

test("another computer's Personal is never listed", () => {
  assert.deepEqual(ids(listedWorkspaces([personal, site, notes])), ["site", "notes"]);
  assert.deepEqual(listedWorkspaces([personal]), []);
});

test("work starts in the workspace last on screen, never in Personal while there is another", () => {
  const all = [personal, site, notes];
  assert.equal(startingWorkspaceId(all, "notes"), "notes");
  assert.equal(startingWorkspaceId(all, "personal"), "site");
  assert.equal(startingWorkspaceId(all, "gone"), "site");
  assert.equal(startingWorkspaceId(all, null), "site");
});

test("a computer with only Personal can still be opened and run its bots", () => {
  assert.equal(startingWorkspaceId([personal], null), "personal");
  assert.deepEqual(ids(startingWorkspaces([personal])), ["personal"]);
  assert.equal(startingWorkspaceId([], null), null);
});

test("another computer's Personal goes by the computer's name, including after a rename", () => {
  const named = namePersonalAfterComputer({ ...threadBoot, workspaces: [personal, site] }, "daryl");
  assert.deepEqual(named.workspaces.map(({ name }) => name), ["daryl", "Site"]);
  assert.deepEqual(namePersonalAfterComputer(named, "Office").workspaces.map(({ name }) => name), ["Office", "Site"]);
});
