import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { ProjectIndexStore } from "@main/projectIndexStore";
import type { ProjectSummary } from "@shared/appTypes";

test("the project list is complete whenever it is read, even while it is being saved", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "nora-projects-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "projects.json");
  const store = new ProjectIndexStore(file, (id) => join(directory, id, "project.json"));
  const at = "2026-01-01T00:00:00.000Z";
  const projects = Array.from({ length: 2000 }, (_, index): ProjectSummary => ({ id: `project-${index}`, name: "Project", rootPath: `/projects/${index}`, versionControl: "none",
    gitCommonDir: "", baseBranch: "", framework: null, platform: "linux", createdAt: at, updatedAt: at, lastOpenedAt: at }));
  await store.saveAll(projects);
  let saving = true;
  const saves = Promise.all(Array.from({ length: 20 }, () => store.saveAll(projects))).finally(() => { saving = false; });
  let reads = 0;
  // The pause leaves the file closed now and then: Windows cannot replace one that is always open.
  while (saving || !reads) { assert.equal((JSON.parse(await readFile(file, "utf8")) as ProjectSummary[]).length, projects.length); reads++; await wait(5); }
  await saves;
  assert.deepEqual(await readdir(directory), ["projects.json"]);
});
