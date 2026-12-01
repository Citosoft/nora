import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import { taskImportSourceSchema } from "@shared/tasks/importSources";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";
import type { TaskImportSourceStore } from "@main/types/tasks/importSources.types";

const storeFileSchema = z.object({
  version: z.literal(1),
  sources: z.array(taskImportSourceSchema)
}).strict();

function loadSources(filePath: string): Map<string, TaskImportSource> {
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = storeFileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return new Map();
    return new Map(parsed.data.sources.map((source) => [source.id, source]));
  } catch {
    return new Map();
  }
}

function writeSources(filePath: string, sources: readonly TaskImportSource[]): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.tmp`;
  writeFileSync(tempPath, JSON.stringify({ version: 1, sources }, null, 2), "utf8");
  renameSync(tempPath, filePath);
}

/** Disk-backed store for workspace repeatable task import sources and their deduplication ledgers. */
export function openTaskImportSourceStore(filePath: string): TaskImportSourceStore {
  const entries = loadSources(filePath);
  const persist = (): void => {
    writeSources(filePath, [...entries.values()]);
  };

  return {
    list: () => [...entries.values()].sort((left, right) => left.name.localeCompare(right.name)),
    listForProject: (projectId) =>
      [...entries.values()]
        .filter((source) => source.projectId === projectId)
        .sort((left, right) => left.name.localeCompare(right.name)),
    get: (id) => entries.get(id) ?? null,
    save(source) {
      entries.set(source.id, source);
      persist();
    },
    remove(id) {
      const deleted = entries.delete(id);
      if (deleted) persist();
      return deleted;
    }
  };
}
