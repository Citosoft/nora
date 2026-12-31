import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { writeJsonFile } from "@main/helpers/writeJsonFile";

async function folder(t: TestContext): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "nora-json-"));
  t.after(() => rm(directory, { recursive: true, force: true, maxRetries: 5 }));
  return directory;
}

test("overlapping saves land in the order they were asked for, each with the value it was given", async (t) => {
  const file = join(await folder(t), "nested", "list.json");
  const value = { save: 0, padding: "x".repeat(500_000) };
  const saves = Array.from({ length: 12 }, (_, save) => {
    value.save = save;
    value.padding = "x".repeat(500_000 - save * 40_000);
    return writeJsonFile(file, value);
  });
  const seen = await Promise.all(saves.map(async (save) => { await save; return (JSON.parse(await readFile(file, "utf8")) as { save: number }).save; }));
  assert.ok(seen.every((read, save) => read >= save), `an older save replaced a newer one: ${seen.join(", ")}`);
  assert.equal((JSON.parse(await readFile(file, "utf8")) as { save: number }).save, 11);
});

test("a save that fails is reported and does not stop the next one", async (t) => {
  const directory = await folder(t);
  const file = join(directory, "list.json");
  await mkdir(join(file, "in-the-way"), { recursive: true });
  await assert.rejects(writeJsonFile(file, 1));
  await rm(file, { recursive: true });
  await writeJsonFile(file, 2);
  assert.equal(await readFile(file, "utf8"), "2");
  assert.deepEqual(await readdir(directory), ["list.json"]);
});
