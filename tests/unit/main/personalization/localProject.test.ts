import assert from "node:assert/strict";
import test from "node:test";
import { ExecutionCommandError } from "@main/execution/errors";
import { resolveLocalProject } from "@main/personalization/localProject";
import { remoteWorkspaceLocation, threadProjectId } from "@/components/app/logic/remoteWorkspace";
import type { ProjectSummary } from "@shared/appTypes";

const local: ProjectSummary = { id: "local", name: "nora", rootPath: "/repo", versionControl: "git", gitCommonDir: "/repo/.git", baseBranch: "main",
  framework: null, platform: "linux", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", lastOpenedAt: "2026-01-01T00:00:00.000Z" };
const remote: ProjectSummary = { ...local, id: "remote", name: "site", rootPath: "/srv/site",
  location: { kind: "ssh", host: "example.test", user: "dev", port: 22, remotePath: "/srv/site" } };

test("only local projects resolve for the execution host, and SSH ones say why", () => {
  assert.deepEqual(resolveLocalProject([local, remote], "local"), { path: "/repo", name: "nora" });
  assert.equal(resolveLocalProject([local, remote], "missing"), null);
  assert.throws(() => resolveLocalProject([local, remote], "remote"), (error: unknown) =>
    error instanceof ExecutionCommandError && error.code === "unavailable" && /“site” on example\.test.*Open a terminal/.test(error.message));
});

test("SSH workspaces are never registered for threads", () => {
  assert.equal(threadProjectId(local), "local");
  assert.equal(threadProjectId(remote), null);
  assert.equal(threadProjectId(null), null);
  assert.equal(remoteWorkspaceLocation(local), null);
  assert.equal(remoteWorkspaceLocation(remote)?.host, "example.test");
});
