import type { IpcMain, IpcMainInvokeEvent } from "electron";
import type { JsonValue } from "@main/jsonValue";
import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import type { NoraTaskStore } from "@main/types/nora-tools/operations.types";
import type {
  TaskImportSource,
  TaskImportSyncResult
} from "@shared/types/tasks/importSources.types";

export interface SaveTaskImportSourceInput {
  id?: string;
  projectId: string;
  workspaceId: string;
  name: string;
  connectorId: string;
  tool: string;
  args: Record<string, JsonValue>;
  select: string;
  column?: string | null;
  intervalMinutes?: number | null;
  enabled?: boolean;
}

export interface TaskImportSourceStore {
  list(): TaskImportSource[];
  listForProject(projectId: string): TaskImportSource[];
  get(id: string): TaskImportSource | null;
  save(source: TaskImportSource): void;
  remove(id: string): boolean;
}

/** One item a source's select expression returned, normalized. `undefined` means the select does not map that field. */
export interface ImportedTaskItem {
  id: string;
  title: string;
  details: string | null;
  url: string | null;
  column: string | null;
  /** `YYYY-MM-DD`, `null` to clear the due date, or `undefined` when not mapped. */
  dueDate: string | null | undefined;
  /** Whether the item is closed in its system, or `undefined` when not mapped. */
  completed: boolean | undefined;
}

export interface TaskImportSourceTimers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface TaskImportSourceServiceOptions {
  store: TaskImportSourceStore;
  connectors: ConnectorToolAccess;
  tasks?: NoraTaskStore;
  nextId(): string;
  now(): string;
  onTasksChanged?: (projectId: string) => void;
  onChanged(sources: TaskImportSource[]): void;
  timers?: TaskImportSourceTimers;
}

export interface TaskImportSourceService {
  start(): void;
  stop(): void;
  list(projectId?: string): TaskImportSource[];
  get(id: string): TaskImportSource | null;
  save(input: SaveTaskImportSourceInput, options?: { syncNow?: boolean }): Promise<{
    source: TaskImportSource;
    sync: TaskImportSyncResult | null;
  }>;
  run(id: string): Promise<TaskImportSyncResult>;
  setEnabled(id: string, enabled: boolean): TaskImportSource;
  remove(id: string): TaskImportSource;
}

export interface TaskImportIpcDeps {
  ipc: Pick<IpcMain, "handle" | "removeHandler">;
  isAllowedSender(event: IpcMainInvokeEvent): boolean;
  service: TaskImportSourceService;
}
