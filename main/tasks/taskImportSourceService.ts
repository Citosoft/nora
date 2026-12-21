import { compileSelect, toolResultInput } from "@main/apps/selectRows";
import { msUntilNextTaskImportSync } from "@main/tasks/taskImportSchedule";
import { importedTaskPatch } from "@main/tasks/importedTaskUpdate";
import { setTaskCompletion } from "@main/tasks/taskCompletion";
import { normalizeTaskDueDate } from "@shared/tasks/taskDueDate";
import { isSameTaskSourceItem, parseTaskDocument, serializeTaskDocument, updateTaskDocument } from "@shared/tasks/taskSource";
import type { WorkspaceTaskSummary } from "@shared/appTypes";
import type { TaskSource } from "@shared/types/tasks/taskSource.types";
import type { JsonValue } from "@main/jsonValue";
import type { ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type {
  ImportedTaskItem,
  SaveTaskImportSourceInput,
  TaskImportSourceService,
  TaskImportSourceServiceOptions
} from "@main/types/tasks/importSources.types";
import { TASK_IMPORT_ITEM_SHAPE, TASK_IMPORT_SOURCE_MAX_ITEMS_PER_RUN } from "@shared/tasks/importSources";
import type {
  TaskImportSource,
  TaskImportSyncResult
} from "@shared/types/tasks/importSources.types";

const RESULT_ERROR_CHARS = 500;

function toolErrorText(result: ConnectorToolCallResult): string {
  const text = result.content
    .flatMap((part) => (part.type === "text" && part.text ? [part.text] : []))
    .join("\n")
    .trim();
  const clipped = text.length > RESULT_ERROR_CHARS ? `${text.slice(0, RESULT_ERROR_CHARS)}…` : text;
  return clipped || "The connector tool returned an error.";
}

function readOptionalString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/** A mapped `due` of null clears the date; an unreadable value is treated as unmapped so it never wipes a good date. */
function readDueDate(record: Record<string, unknown>): string | null | undefined {
  if (!("due" in record) || record.due === undefined) return undefined;
  if (record.due === null || record.due === "") return null;
  return normalizeTaskDueDate(record.due) ?? undefined;
}

function readId(record: Record<string, unknown>): string | null {
  const raw = record.id;
  if (typeof raw === "string" && raw.trim()) return raw.trim();
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  return readOptionalString(record, "url");
}

async function extractImportItems(selectExpression: string, raw: JsonValue): Promise<ImportedTaskItem[]> {
  const selected = await compileSelect(selectExpression).evaluate(raw);
  if (selected === null || selected === undefined) return [];
  const rows = Array.isArray(selected) ? selected : [selected];
  const items: ImportedTaskItem[] = [];

  for (const row of rows.slice(0, TASK_IMPORT_SOURCE_MAX_ITEMS_PER_RUN)) {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new Error(
        `The select expression must evaluate to an array of objects: ${TASK_IMPORT_ITEM_SHAPE}.`
      );
    }
    const record = row as Record<string, unknown>;
    const title = readOptionalString(record, "title");
    if (!title) {
      throw new Error("Every object returned by select must have a non-empty string \"title\".");
    }
    const id = readId(record);
    if (!id) {
      throw new Error(`Item "${title}" is missing a stable "id" (or "url") for deduplication.`);
    }
    items.push({
      id: id.slice(0, 512),
      title: title.slice(0, 200),
      details: readOptionalString(record, "details"),
      url: readOptionalString(record, "url"),
      column: readOptionalString(record, "column"),
      dueDate: readDueDate(record),
      completed: typeof record.completed === "boolean" ? record.completed : undefined
    });
  }

  return items;
}

/** Imported task file: the item's origin and due date as frontmatter, then a Markdown body with the title and details. */
function formatImportedTaskMarkdown(item: ImportedTaskItem, source: TaskSource): string {
  const body = `# ${item.title}\n${item.details ? `\n${item.details}\n` : ""}`;
  return serializeTaskDocument({ source: { ...source, externalId: item.id, url: item.url }, dueDate: item.dueDate ?? null, body });
}

/**
 * Direct-MCP repeatable task import service: invokes connector MCP tools directly (no LLM),
 * shapes rows with JSONata, creates new board tasks and updates the ones already tracking an item,
 * and schedules background interval syncs.
 */
export function createTaskImportSourceService(options: TaskImportSourceServiceOptions): TaskImportSourceService {
  const { store, connectors, nextId, now } = options;
  const timers = options.timers ?? {
    // Unref'd so a pending sync never keeps a process (such as a test run) alive on its own.
    setTimeout: (callback, ms) => setTimeout(callback, ms).unref(),
    clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout)
  };
  const activeTimers = new Map<string, unknown>();
  const inflight = new Map<string, Promise<TaskImportSyncResult>>();

  const publish = (): void => {
    options.onChanged(store.list());
  };

  const clearTimer = (id: string): void => {
    const handle = activeTimers.get(id);
    if (handle !== undefined) {
      timers.clearTimeout(handle);
      activeTimers.delete(id);
    }
  };

  /** Arms a one-shot timer for the source's next deadline; every finished run re-arms it from the new lastSyncAt. */
  const scheduleSource = (source: TaskImportSource): void => {
    clearTimer(source.id);
    const delayMs = msUntilNextTaskImportSync(source, Date.parse(now()));
    if (delayMs === null) return;
    const handle = timers.setTimeout(() => {
      activeTimers.delete(source.id);
      void run(source.id).catch(() => undefined);
    }, delayMs);
    activeTimers.set(source.id, handle);
  };

  const requireTasksStore = () => {
    if (!options.tasks) throw new Error("The workspace task store is unavailable.");
    return options.tasks;
  };

  const resolveColumnId = async (projectId: string, column: string): Promise<string> => {
    const taskStore = requireTasksStore();
    const board = await taskStore.board(projectId);
    const wanted = column.trim().toLocaleLowerCase();
    const section = board.sections.find(
      (entry) => entry.id.toLocaleLowerCase() === wanted || entry.title.toLocaleLowerCase() === wanted
    );
    if (!section) {
      throw new Error(`No column "${column}". Columns: ${board.sections.map((entry) => entry.title).join(", ")}.`);
    }
    return section.id;
  };

  const placeTaskInColumn = async (projectId: string, taskPath: string, column: string): Promise<void> => {
    const taskStore = requireTasksStore();
    const board = await taskStore.board(projectId);
    const wanted = column.trim().toLocaleLowerCase();
    const section = board.sections.find(
      (entry) => entry.id.toLocaleLowerCase() === wanted || entry.title.toLocaleLowerCase() === wanted
    );
    if (!section) return;
    const last = Math.max(
      -1,
      ...Object.entries(board.taskPositions)
        .filter(([key, position]) => key !== taskPath && position.sectionId === section.id)
        .map(([, position]) => position.order)
    );
    await taskStore.saveBoard(projectId, {
      ...board,
      taskPositions: {
        ...board.taskPositions,
        [taskPath]: { sectionId: section.id, order: last + 1 }
      }
    });
  };

  /**
   * Brings an existing task in line with its item (title, due date, link) and completes it once the item is closed
   * in its system. Completion only flows that way: a task finished in Nora is not reopened while the item stays open.
   * Returns whether anything changed; a task whose frontmatter is not valid YAML is left alone.
   */
  const updateImportedTask = async (projectId: string, task: WorkspaceTaskSummary, item: ImportedTaskItem, source: TaskSource): Promise<boolean> => {
    const taskStore = requireTasksStore();
    let changed = false;
    const content = await taskStore.read(projectId, task.path);
    const patch = importedTaskPatch(parseTaskDocument(content), item, source);
    if (patch) {
      let next: string | null = null;
      try {
        next = updateTaskDocument(content, patch);
      } catch {
        next = null;
      }
      if (next !== null && next !== content) {
        await taskStore.write(projectId, task.path, next);
        changed = true;
      }
    }
    if (item.completed === true && !task.completed) {
      await setTaskCompletion(taskStore, projectId, task, await taskStore.board(projectId), true);
      changed = true;
    }
    return changed;
  };

  const run = async (id: string): Promise<TaskImportSyncResult> => {
    const running = inflight.get(id);
    if (running) return running;

    const existing = store.get(id);
    if (!existing) throw new Error(`No task import source with id "${id}".`);
    const taskStore = requireTasksStore();

    const work = (async (): Promise<TaskImportSyncResult> => {
      store.save({ ...existing, lastSyncStatus: "syncing", lastSyncMessage: null });
      publish();

      try {
        const result = await connectors.call(existing.connectorId, existing.tool, existing.args, {
          subject: { workspaceId: existing.workspaceId, botId: null },
          caller: { kind: "task-import", sourceId: existing.id }
        });
        if (result.isError) {
          throw new Error(toolErrorText(result));
        }

        const raw = toolResultInput(result);
        const extracted = await extractImportItems(existing.select, raw);
        const latest = store.get(id) ?? existing;
        const projectId = latest.projectId;
        const system = connectors.available({ workspaceId: latest.workspaceId, botId: null })
          .find((connector) => connector.id === latest.connectorId)?.name ?? latest.name;
        const itemSource: TaskSource = { system, externalId: null, url: null, connectorId: latest.connectorId, importSourceId: latest.id };
        // The board's task files are the record of what is imported: a task (open or completed) naming the item in
        // its source frontmatter is updated from it, and a deleted task is re-imported on the next sync. Matching by
        // system as well as connector also picks up earlier create_task imports and tasks from other sources.
        const tracked = new Map<string, WorkspaceTaskSummary>();
        for (const task of await taskStore.list(projectId)) {
          const externalId = task.source?.externalId;
          if (externalId && task.source && isSameTaskSourceItem(task.source, { ...itemSource, externalId })) tracked.set(externalId, task);
        }
        const createdTitles: string[] = [];
        let updatedCount = 0;
        let skippedCount = 0;

        for (const item of extracted) {
          const task = tracked.get(item.id);
          if (task) {
            if (await updateImportedTask(projectId, task, item, itemSource)) updatedCount += 1;
            else skippedCount += 1;
            continue;
          }
          // Items already closed in their system only update tasks that exist; they are not imported as new work.
          if (item.completed === true) {
            skippedCount += 1;
            continue;
          }
          const markdown = formatImportedTaskMarkdown(item, itemSource);
          const taskPath = await taskStore.create(latest.projectId, item.title, markdown);
          const targetColumn = item.column ?? latest.column;
          if (targetColumn) {
            await placeTaskInColumn(latest.projectId, taskPath, targetColumn);
          }
          tracked.set(item.id, { path: taskPath, title: item.title, updatedAt: null, completed: false, source: { ...itemSource, externalId: item.id }, dueDate: item.dueDate ?? null });
          createdTitles.push(item.title);
        }

        const timestamp = now();
        const saved: TaskImportSource = {
          ...(store.get(id) ?? latest),
          lastSyncAt: timestamp,
          lastSyncStatus: "ok",
          lastSyncMessage: null,
          lastImportedCount: createdTitles.length,
          updatedAt: timestamp
        };
        store.save(saved);
        if (createdTitles.length > 0 || updatedCount > 0) {
          options.onTasksChanged?.(saved.projectId);
        }
        publish();

        return {
          source: saved,
          matchedCount: extracted.length,
          createdCount: createdTitles.length,
          updatedCount,
          skippedCount,
          createdTitles
        };
      } catch (error: unknown) {
        const message = error instanceof Error && error.message ? error.message : "Task import sync failed.";
        const current = store.get(id) ?? existing;
        const timestamp = now();
        store.save({
          ...current,
          lastSyncAt: timestamp,
          lastSyncStatus: "error",
          lastSyncMessage: message.slice(0, 1_000),
          updatedAt: timestamp
        });
        publish();
        throw new Error(message);
      } finally {
        inflight.delete(id);
        const latest = store.get(id);
        if (latest) scheduleSource(latest);
      }
    })();

    inflight.set(id, work);
    return work;
  };

  return {
    start() {
      for (const source of store.list()) {
        // A "syncing" status on launch is left over from a sync that Nora quit during.
        const settled: TaskImportSource = source.lastSyncStatus === "syncing" ? { ...source, lastSyncStatus: "idle" } : source;
        if (settled !== source) store.save(settled);
        scheduleSource(settled);
      }
    },
    stop() {
      for (const id of [...activeTimers.keys()]) {
        clearTimer(id);
      }
    },
    list(projectId) {
      const items = projectId ? store.listForProject(projectId) : store.list();
      return items;
    },
    get(id) {
      const source = store.get(id);
      return source ? source : null;
    },
    async save(input: SaveTaskImportSourceInput, saveOptions?: { syncNow?: boolean }) {
      const available = connectors.available({ workspaceId: input.workspaceId, botId: null });
      if (!available.some((connector) => connector.id === input.connectorId)) {
        throw new Error("That connector is not enabled or available in this workspace.");
      }
      // Validate JSONata expression syntax before persisting.
      compileSelect(input.select);

      const normalizedColumn = input.column?.trim() || null;
      if (normalizedColumn) {
        await resolveColumnId(input.projectId, normalizedColumn);
      }

      const existing = input.id ? store.get(input.id) : null;
      if (input.id && !existing) {
        throw new Error(`No task import source with id "${input.id}". Call list_task_import_sources for the ids.`);
      }

      const timestamp = now();

      const source: TaskImportSource = {
        id: existing?.id ?? nextId(),
        projectId: existing?.projectId ?? input.projectId,
        workspaceId: existing?.workspaceId ?? input.workspaceId,
        name: input.name.trim(),
        connectorId: input.connectorId,
        tool: input.tool.trim(),
        args: input.args,
        select: input.select.trim(),
        column: normalizedColumn,
        intervalMinutes: input.intervalMinutes ?? null,
        enabled: input.enabled ?? existing?.enabled ?? true,
        lastSyncAt: existing?.lastSyncAt ?? null,
        lastSyncStatus: existing?.lastSyncStatus ?? "idle",
        lastSyncMessage: existing?.lastSyncMessage ?? null,
        lastImportedCount: existing?.lastImportedCount ?? 0,
        createdAt: existing?.createdAt ?? timestamp,
        updatedAt: timestamp
      };

      store.save(source);
      scheduleSource(source);
      publish();

      if (saveOptions?.syncNow === false) {
        return { source: source, sync: null };
      }
      const sync = await run(source.id);
      return { source: sync.source, sync };
    },
    run,
    setEnabled(id, enabled) {
      const existing = store.get(id);
      if (!existing) throw new Error(`No task import source with id "${id}".`);
      const updated: TaskImportSource = { ...existing, enabled, updatedAt: now() };
      store.save(updated);
      scheduleSource(updated);
      publish();
      return updated;
    },
    remove(id) {
      const existing = store.get(id);
      if (!existing) throw new Error(`No task import source with id "${id}".`);
      clearTimer(id);
      store.remove(id);
      publish();
      return existing;
    }
  };
}
