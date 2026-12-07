import { existsSync } from "node:fs";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isNodeError } from "@main/nodeErrors";
import type { AppSettings } from "@shared/appTypes";

interface LegacyWorkspaceRef {
  projectId: string;
  environmentId: string;
  checkoutId: string;
  path: string;
  branch: string;
  access: "read" | "write";
  versionControl?: "git" | "none";
}

interface LegacyWorkspaceEntry {
  id: string;
  name: string;
  shellProjectId?: string;
  kind: "personal" | "folder" | "repository";
  workspace: LegacyWorkspaceRef;
  checkouts?: LegacyWorkspaceRef[];
}

interface LegacyWorkspaceIndex {
  version: number;
  workspaces: LegacyWorkspaceEntry[];
}

export interface MigrateWorkspaceIdsOptions {
  stateDirectory: string;
  indexPath?: string;
  /** Resolves the unified shell project ID for a legacy `personal:<env>` workspace entry. */
  resolvePersonalId?: (canonicalPath: string) => string;
  updateSettings?: (change: (settings: AppSettings) => AppSettings) => Promise<AppSettings>;
}

export interface MigrateWorkspaceIdsResult {
  migrated: Record<string, string>;
}

function remapCheckoutId(checkoutId: string, oldId: string, newId: string): string {
  const prefix = `registration:${oldId}`;
  if (checkoutId === prefix) return `registration:${newId}`;
  if (checkoutId.startsWith(`${prefix}:`)) return `registration:${newId}${checkoutId.slice(prefix.length)}`;
  return checkoutId;
}

function remapWorkspaceRef(ref: LegacyWorkspaceRef, idMap: ReadonlyMap<string, string>): LegacyWorkspaceRef {
  const mapped = idMap.get(ref.projectId);
  if (!mapped) return ref;
  return {
    ...ref,
    projectId: mapped,
    checkoutId: remapCheckoutId(ref.checkoutId, ref.projectId, mapped)
  };
}

function remapCheckoutIdAcrossMap(checkoutId: string, idMap: ReadonlyMap<string, string>): string {
  for (const [oldId, newId] of idMap) {
    const next = remapCheckoutId(checkoutId, oldId, newId);
    if (next !== checkoutId) return next;
  }
  return checkoutId;
}

function remapJsonValue(value: unknown, idMap: ReadonlyMap<string, string>): { value: unknown; changed: boolean } {
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const mapped = remapJsonValue(item, idMap);
      if (mapped.changed) changed = true;
      return mapped.value;
    });
    return changed ? { value: next, changed: true } : { value, changed: false };
  }
  if (!value || typeof value !== "object") {
    return { value, changed: false };
  }

  const record = value as Record<string, unknown>;
  let changed = false;
  const next: Record<string, unknown> = {};

  for (const [key, entry] of Object.entries(record)) {
    if ((key === "projectId" || key === "workspaceId") && typeof entry === "string") {
      const mapped = idMap.get(entry);
      if (mapped) {
        next[key] = mapped;
        changed = true;
        continue;
      }
    }
    if (key === "checkoutId" && typeof entry === "string") {
      const mapped = remapCheckoutIdAcrossMap(entry, idMap);
      if (mapped !== entry) {
        next[key] = mapped;
        changed = true;
        continue;
      }
    }
    if (key === "workspaceIds" && Array.isArray(entry)) {
      let arrChanged = false;
      const mappedArr = entry.map((item) => {
        if (typeof item === "string") {
          const mapped = idMap.get(item);
          if (mapped) { arrChanged = true; return mapped; }
        }
        return item;
      });
      if (arrChanged) {
        next[key] = [...new Set(mappedArr)];
        changed = true;
        continue;
      }
    }
    const nested = remapJsonValue(entry, idMap);
    if (nested.changed) changed = true;
    next[key] = nested.value;
  }

  return changed ? { value: next, changed: true } : { value, changed: false };
}

async function writeFileAtomically(filePath: string, content: string): Promise<void> {
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { mode: 0o600, flag: "wx" });
    await rename(temporary, filePath);
  } finally {
    await rm(temporary, { force: true });
  }
}

function tableExists(db: DatabaseSync, tableName: string): boolean {
  const row = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(tableName) as { name?: string } | undefined;
  return row?.name === tableName;
}

function migrateExecutionSqlite(dbPath: string, idMap: ReadonlyMap<string, string>): void {
  if (!existsSync(dbPath)) return;
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("BEGIN IMMEDIATE");
    if (tableExists(db, "conversation_heads")) {
      const rows = db.prepare("SELECT id, project_id, checkout_id, json FROM conversation_heads").all() as Array<{
        id: string;
        project_id: string;
        checkout_id: string;
        json: string;
      }>;
      const update = db.prepare("UPDATE conversation_heads SET project_id = ?, checkout_id = ?, json = ? WHERE id = ?");
      for (const row of rows) {
        const nextProjectId = idMap.get(row.project_id) ?? row.project_id;
        const nextCheckoutId = remapCheckoutIdAcrossMap(row.checkout_id, idMap);
        let nextJson = row.json;
        let jsonChanged = false;
        try {
          const parsed: unknown = JSON.parse(row.json);
          const mapped = remapJsonValue(parsed, idMap);
          if (mapped.changed) {
            nextJson = JSON.stringify(mapped.value);
            jsonChanged = true;
          }
        } catch {
          // Leave malformed rows untouched.
        }
        if (nextProjectId !== row.project_id || nextCheckoutId !== row.checkout_id || jsonChanged) {
          update.run(nextProjectId, nextCheckoutId, nextJson, row.id);
        }
      }
    }
    if (tableExists(db, "conversation_runs")) {
      const rows = db.prepare("SELECT position, json FROM conversation_runs").all() as Array<{ position: number; json: string }>;
      const update = db.prepare("UPDATE conversation_runs SET json = ? WHERE position = ?");
      for (const row of rows) {
        let shouldInspect = false;
        for (const oldId of idMap.keys()) {
          if (row.json.includes(oldId)) { shouldInspect = true; break; }
        }
        if (!shouldInspect) continue;
        try {
          const parsed: unknown = JSON.parse(row.json);
          const mapped = remapJsonValue(parsed, idMap);
          if (mapped.changed) {
            update.run(JSON.stringify(mapped.value), row.position);
          }
        } catch {
          // Leave malformed rows untouched.
        }
      }
    }
    if (tableExists(db, "events")) {
      const rows = db.prepare("SELECT cursor, json FROM events").all() as Array<{ cursor: number; json: string }>;
      const update = db.prepare("UPDATE events SET json = ? WHERE cursor = ?");
      for (const row of rows) {
        let shouldInspect = false;
        for (const oldId of idMap.keys()) {
          if (row.json.includes(oldId)) { shouldInspect = true; break; }
        }
        if (!shouldInspect) continue;
        try {
          const parsed: unknown = JSON.parse(row.json);
          const mapped = remapJsonValue(parsed, idMap);
          if (mapped.changed) {
            update.run(JSON.stringify(mapped.value), row.cursor);
          }
        } catch {
          // Leave malformed rows untouched.
        }
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch { /* ignore */ }
    throw error;
  } finally {
    db.close();
  }
}

function migrateBotMemorySqlite(dbPath: string, idMap: ReadonlyMap<string, string>): void {
  if (!existsSync(dbPath)) return;
  const db = new DatabaseSync(dbPath);
  try {
    if (!tableExists(db, "bot_memories")) return;
    db.exec("BEGIN IMMEDIATE");
    const update = db.prepare("UPDATE bot_memories SET workspace_id = ? WHERE workspace_id = ?");
    for (const [oldId, newId] of idMap) {
      update.run(newId, oldId);
    }
    db.exec("COMMIT");
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch { /* ignore */ }
    throw error;
  } finally {
    db.close();
  }
}

function migrateJsonColumnTable(dbPath: string, tableName: string, idColumn: string, jsonColumns: readonly string[], idMap: ReadonlyMap<string, string>): void {
  if (!existsSync(dbPath)) return;
  const db = new DatabaseSync(dbPath);
  try {
    if (!tableExists(db, tableName)) return;
    db.exec("BEGIN IMMEDIATE");
    const selectCols = [idColumn, ...jsonColumns].join(", ");
    const rows = db.prepare(`SELECT ${selectCols} FROM ${tableName}`).all() as Array<Record<string, unknown>>;
    const setClause = jsonColumns.map((col) => `${col} = ?`).join(", ");
    const update = db.prepare(`UPDATE ${tableName} SET ${setClause} WHERE ${idColumn} = ?`);
    for (const row of rows) {
      let rowChanged = false;
      const nextValues: string[] = [];
      for (const col of jsonColumns) {
        const raw = typeof row[col] === "string" ? (row[col] as string) : "";
        let next = raw;
        try {
          const parsed: unknown = JSON.parse(raw);
          const mapped = remapJsonValue(parsed, idMap);
          if (mapped.changed) {
            next = JSON.stringify(mapped.value);
            rowChanged = true;
          }
        } catch {
          // Keep as-is.
        }
        nextValues.push(next);
      }
      if (rowChanged) {
        update.run(...nextValues, row[idColumn] as string | number);
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch { /* ignore */ }
    throw error;
  } finally {
    db.close();
  }
}

async function migrateJsonFile(filePath: string, idMap: ReadonlyMap<string, string>): Promise<void> {
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return;
    throw error;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const mapped = remapJsonValue(parsed, idMap);
    if (mapped.changed) {
      await writeFileAtomically(filePath, JSON.stringify(mapped.value, null, 2));
    }
  } catch {
    // Do not corrupt unreadable JSON files.
  }
}

function remapRecordKeys<T>(record: Record<string, T>, idMap: ReadonlyMap<string, string>): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(record)) {
    const targetKey = idMap.get(key) ?? key;
    // Prefer an entry already keyed by the canonical ID over a legacy duplicate.
    if (!(targetKey in next) || key === targetKey) {
      next[targetKey] = value;
    }
  }
  return next;
}

/**
 * One-time idempotent startup migration that unifies legacy `NativeWorkspace.id` and `shellProjectId`
 * into a single canonical workspace ID across `workspaces.json`, SQLite stores, JSON stores, and `AppSettings`.
 */
export async function migrateLegacyWorkspaceIds(options: MigrateWorkspaceIdsOptions): Promise<MigrateWorkspaceIdsResult> {
  const indexPath = options.indexPath ?? join(options.stateDirectory, "native-workspaces.json");
  let rawIndex: string;
  try {
    rawIndex = await readFile(indexPath, "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return { migrated: {} };
    throw error;
  }

  let parsed: LegacyWorkspaceIndex;
  try {
    const json: unknown = JSON.parse(rawIndex);
    if (!json || typeof json !== "object" || !Array.isArray((json as LegacyWorkspaceIndex).workspaces)) {
      return { migrated: {} };
    }
    parsed = json as LegacyWorkspaceIndex;
  } catch {
    return { migrated: {} };
  }

  const hasLegacyField = parsed.workspaces.some((entry) => "shellProjectId" in entry);
  const idMap = new Map<string, string>();
  for (const entry of parsed.workspaces) {
    if (typeof entry.shellProjectId === "string" && entry.shellProjectId.trim().length > 0 && entry.shellProjectId !== entry.id) {
      idMap.set(entry.id, entry.shellProjectId);
    } else if (options.resolvePersonalId && entry.kind === "personal" && entry.id.startsWith("personal:")) {
      const targetId = options.resolvePersonalId(entry.workspace.path);
      if (targetId && targetId !== entry.id) {
        idMap.set(entry.id, targetId);
      }
    }
  }

  if (!hasLegacyField && idMap.size === 0) {
    return { migrated: {} };
  }

  if (idMap.size > 0) {
    migrateExecutionSqlite(join(options.stateDirectory, "execution.sqlite"), idMap);
    migrateBotMemorySqlite(join(options.stateDirectory, "bot-memory.sqlite"), idMap);
    migrateJsonColumnTable(join(options.stateDirectory, "apps.sqlite"), "apps", "id", ["summary", "data"], idMap);
    migrateJsonColumnTable(join(options.stateDirectory, "apps.sqlite"), "app_versions", "rowid", ["summary"], idMap);
    migrateJsonColumnTable(join(options.stateDirectory, "bot-routines.sqlite"), "routines", "id", ["data"], idMap);
    migrateJsonColumnTable(join(options.stateDirectory, "bot-routines.sqlite"), "routine_runs", "id", ["data"], idMap);
    await migrateJsonFile(join(options.stateDirectory, "secrets.json"), idMap);
    await migrateJsonFile(join(options.stateDirectory, "connectors.json"), idMap);
    await migrateJsonFile(join(options.stateDirectory, "task-import-sources.json"), idMap);

    if (options.updateSettings) {
      await options.updateSettings((settings) => ({
        ...settings,
        personalization: {
          ...settings.personalization,
          workspaceRoles: remapRecordKeys(settings.personalization.workspaceRoles, idMap),
          ...(settings.personalization.bots ? {
            bots: {
              ...settings.personalization.bots,
              workspaces: Object.fromEntries(
                Object.entries(remapRecordKeys(settings.personalization.bots.workspaces, idMap)).map(([wsId, entry]) => [
                  wsId,
                  {
                    ...entry,
                    private: entry.private.map((bot) =>
                      bot.scope.kind === "workspace" && idMap.has(bot.scope.workspaceId)
                        ? { ...bot, scope: { ...bot.scope, workspaceId: idMap.get(bot.scope.workspaceId)! } }
                        : bot
                    )
                  }
                ])
              )
            }
          } : {})
        },
        obsidian: {
          ...settings.obsidian,
          workspaceBindings: remapRecordKeys(settings.obsidian.workspaceBindings, idMap),
          promptedWorkspaceIds: [...new Set(settings.obsidian.promptedWorkspaceIds.map((id) => idMap.get(id) ?? id))]
        }
      }));
    }
  }

  // Rewrite workspaces.json with unified IDs and without `shellProjectId`.
  const seenIds = new Set<string>();
  const cleanedWorkspaces: Array<Omit<LegacyWorkspaceEntry, "shellProjectId">> = [];
  for (const entry of parsed.workspaces) {
    const nextId = idMap.get(entry.id) ?? entry.id;
    if (seenIds.has(nextId)) continue;
    seenIds.add(nextId);
    const { shellProjectId: _dropped, ...rest } = entry;
    cleanedWorkspaces.push({
      ...rest,
      id: nextId,
      workspace: remapWorkspaceRef(rest.workspace, idMap),
      ...(rest.checkouts ? { checkouts: rest.checkouts.map((checkout) => remapWorkspaceRef(checkout, idMap)) } : {})
    });
  }

  await writeFileAtomically(indexPath, JSON.stringify({ version: parsed.version, workspaces: cleanedWorkspaces }));

  return { migrated: Object.fromEntries(idMap) };
}
