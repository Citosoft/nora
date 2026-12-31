import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { replaceFile } from "./replaceFile";

/** The latest save of each file that is still being written. */
const saving = new Map<string, Promise<void>>();

/**
 * Replaces a JSON file whole, so stopping partway leaves the previous version rather than one cut short. Saves of one file
 * take turns, so an earlier one that had to wait for a busy file never lands on top of a later one.
 */
export function writeJsonFile(file: string, value: unknown): Promise<void> {
  const contents = JSON.stringify(value, null, 2);
  const key = path.resolve(file);
  const save = (saving.get(key) ?? Promise.resolve()).catch(() => undefined).then(() => replaceContents(file, contents));
  saving.set(key, save);
  const forget = (): void => { if (saving.get(key) === save) saving.delete(key); };
  save.then(forget, forget);
  return save;
}

async function replaceContents(file: string, contents: string): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, contents, "utf8");
    await replaceFile(temporary, file);
  } finally { await rm(temporary, { force: true }); }
}
