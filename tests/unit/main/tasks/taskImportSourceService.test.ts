import assert from "node:assert/strict";
import test from "node:test";
import { createTaskImportSourceService } from "@main/tasks/taskImportSourceService";
import type { ConnectorToolAccess, ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type { NoraTaskStore } from "@main/types/nora-tools/operations.types";
import type { TaskImportSourceStore } from "@main/types/tasks/importSources.types";
import { createDefaultWorkspaceTaskBoard, type WorkspaceTaskBoard, type WorkspaceTaskSummary } from "@shared/appTypes";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";
import { parseTaskDocument, serializeTaskDocument } from "@shared/tasks/taskSource";

const CONNECTOR_ID = "11111111-1111-4111-8111-111111111111";

function createMemoryStore(): TaskImportSourceStore {
  const map = new Map<string, TaskImportSource>();
  return {
    list: () => [...map.values()],
    listForProject: (projectId) => [...map.values()].filter((entry) => entry.projectId === projectId),
    get: (id) => map.get(id) ?? null,
    save: (source) => { map.set(source.id, source); },
    remove: (id) => map.delete(id)
  };
}

function createFakeTaskStore() {
  const created: { projectId: string; title: string; content: string; path: string }[] = [];
  let board: WorkspaceTaskBoard = createDefaultWorkspaceTaskBoard();
  let seq = 0;

  const store: NoraTaskStore = {
    async list() {
      return created.map<WorkspaceTaskSummary>((entry) => ({
        path: entry.path,
        title: entry.title,
        updatedAt: null,
        completed: entry.path.startsWith(".nora/tasks/completed/"),
        source: parseTaskDocument(entry.content).source,
        dueDate: parseTaskDocument(entry.content).dueDate
      }));
    },
    async read(_projectId, path) {
      return created.find((entry) => entry.path === path)?.content ?? "";
    },
    async move(_projectId, fromPath, toPath) {
      const entry = created.find((candidate) => candidate.path === fromPath);
      if (entry) entry.path = toPath;
    },
    async write(_projectId, path, content) {
      const entry = created.find((candidate) => candidate.path === path);
      if (!entry) throw new Error(`Missing task ${path}`);
      entry.content = content;
    },
    async board() {
      return board;
    },
    async saveBoard(_projectId, next) {
      board = next;
      return board;
    },
    async create(projectId, title, content) {
      const path = `.nora/tasks/imported-${++seq}.md`;
      created.push({ projectId, title, content, path });
      board = {
        ...board,
        taskPositions: {
          ...board.taskPositions,
          [path]: { sectionId: board.sections[0]?.id ?? "todo", order: seq }
        }
      };
      return path;
    }
  };

  /** Deletes a task file, as the user removing it from the board would. */
  const deleteTask = (path: string): void => {
    const index = created.findIndex((entry) => entry.path === path);
    if (index >= 0) created.splice(index, 1);
  };

  return { store, created, deleteTask, getBoard: () => board };
}

function createFakeConnectors(callHandler: ConnectorToolAccess["call"]): ConnectorToolAccess {
  const linear: Connector = {
    id: CONNECTOR_ID,
    name: "Linear",
    serverName: "linear",
    url: "https://mcp.linear.app/sse",
    enabled: true,
    status: "connected",
    auth: { kind: "oauth", customClient: false, signedIn: true },
    access: { workspaces: { kind: "all" }, bots: { kind: "all" } },
    logo: { kind: "domain", domain: "linear.app" },
    tools: []
  };
  return {
    available: () => [linear],
    call: callHandler
  };
}

test("taskImportSourceService executes direct MCP tool calls, shapes tasks via JSONata, places columns, and deduplicates repeat syncs", async () => {
  const taskNotifications: string[] = [];
  const broadcasts: TaskImportSource[][] = [];
  const tasks = createFakeTaskStore();
  let responsePayload: unknown = {
    issues: [
      { id: "LIN-1", title: "Fix OAuth refresh", description: "Refresh expired tokens.", url: "https://linear.app/issue/LIN-1" },
      { id: "LIN-2", title: "Add dark theme polish", description: "Audit borders.", url: "https://linear.app/issue/LIN-2" }
    ]
  };
  let callCount = 0;

  const connectors = createFakeConnectors(async (connectorId, tool, args) => {
    callCount += 1;
    assert.equal(connectorId, CONNECTOR_ID);
    assert.equal(tool, "list_issues");
    assert.deepEqual(args, { team: "CORE" });
    return {
      content: [{ type: "text", text: JSON.stringify(responsePayload) }]
    } satisfies ConnectorToolCallResult;
  });

  const service = createTaskImportSourceService({
    store: createMemoryStore(),
    connectors,
    timers: { setTimeout: () => 0, clearTimeout: () => {} },
    tasks: tasks.store,
    nextId: () => "src-1",
    now: () => "2026-11-30T12:00:00.000Z",
    onTasksChanged: (projectId) => taskNotifications.push(projectId),
    onChanged: (sources) => broadcasts.push(sources)
  });

  const first = await service.save({
    projectId: "proj-1",
    workspaceId: "ws-1",
    name: "Linear Core",
    connectorId: CONNECTOR_ID,
    tool: "list_issues",
    args: { team: "CORE" },
    select: 'issues.{ "id": id, "title": title, "details": description, "url": url }',
    column: "In Progress",
    intervalMinutes: 60
  });

  assert.equal(callCount, 1);
  assert.equal(first.sync?.createdCount, 2);
  assert.equal(first.sync?.skippedCount, 0);
  assert.equal(first.source.lastImportedCount, 2);
  assert.equal(first.source.lastSyncStatus, "ok");
  assert.equal(tasks.created.length, 2);
  const firstDocument = parseTaskDocument(tasks.created[0]?.content ?? "");
  assert.deepEqual(firstDocument.source, {
    system: "Linear",
    externalId: "LIN-1",
    url: "https://linear.app/issue/LIN-1",
    connectorId: CONNECTOR_ID,
    importSourceId: "src-1"
  });
  assert.equal(firstDocument.body, "\n# Fix OAuth refresh\n\nRefresh expired tokens.\n");
  assert.equal(tasks.getBoard().taskPositions[tasks.created[0]!.path]?.sectionId, "in-progress");
  assert.deepEqual(taskNotifications, ["proj-1"]);

  // Second run with one existing item + one new item imports only the new item.
  responsePayload = {
    issues: [
      { id: "LIN-2", title: "Add dark theme polish", description: "Audit borders.", url: "https://linear.app/issue/LIN-2" },
      { id: "LIN-3", title: "Ship MCP sync", description: "Direct calls.", url: "https://linear.app/issue/LIN-3" }
    ]
  };
  const second = await service.run("src-1");
  assert.equal(callCount, 2);
  assert.equal(second.matchedCount, 2);
  assert.equal(second.createdCount, 1);
  assert.equal(second.skippedCount, 1);
  assert.deepEqual(second.createdTitles, ["Ship MCP sync"]);
  assert.equal(second.source.lastImportedCount, 1);
  assert.ok(broadcasts.length > 0);

  // Deleting an imported task locally lets the next sync bring it back; the other tasks are still skipped.
  const polish = tasks.created.find((entry) => entry.title === "Add dark theme polish");
  assert.ok(polish);
  tasks.deleteTask(polish.path);
  const third = await service.run("src-1");
  assert.deepEqual(third.createdTitles, ["Add dark theme polish"]);
  assert.equal(third.skippedCount, 1);
  assert.equal(tasks.created.filter((entry) => entry.title === "Add dark theme polish").length, 1);
  service.stop();
});

test("taskImportSourceService skips items already tracked by board tasks, validates select/column, tracks errors, and manages interval timers", async () => {
  const tasks = createFakeTaskStore();
  let failTool = false;
  const scheduledMs: number[] = [];
  let cleared = 0;

  const connectors = createFakeConnectors(async () => {
    if (failTool) {
      return { isError: true, content: [{ type: "text", text: "Rate limit exceeded" }] };
    }
    return {
      content: [{ type: "text", text: JSON.stringify([{ id: "EXT-1", title: "Already imported" }, { id: "EXT-2", title: "Brand new" }]) }]
    };
  });

  const service = createTaskImportSourceService({
    store: createMemoryStore(),
    connectors,
    tasks: tasks.store,
    nextId: () => "src-2",
    now: () => "2026-11-30T12:00:00.000Z",
    onChanged: () => {},
    timers: {
      setTimeout: (_cb, ms) => {
        scheduledMs.push(ms);
        return scheduledMs.length;
      },
      clearTimeout: () => {
        cleared += 1;
      }
    }
  });

  await assert.rejects(
    service.save({
      projectId: "proj-1",
      workspaceId: "ws-1",
      name: "Bad select",
      connectorId: CONNECTOR_ID,
      tool: "list",
      args: {},
      select: "[[[invalid"
    }),
    /select expression could not be parsed/
  );

  await assert.rejects(
    service.save({
      projectId: "proj-1",
      workspaceId: "ws-1",
      name: "Bad column",
      connectorId: CONNECTOR_ID,
      tool: "list",
      args: {},
      select: "$",
      column: "Missing Column"
    }),
    /No column "Missing Column"/
  );

  await tasks.store.create("proj-1", "Already imported", serializeTaskDocument({
    source: { system: "Linear", externalId: "EXT-1", url: null, connectorId: CONNECTOR_ID, importSourceId: "src-old" },
    dueDate: null,
    body: "# Already imported\n"
  }));
  const saved = await service.save({
    projectId: "proj-1",
    workspaceId: "ws-1",
    name: "Tracked sync",
    connectorId: CONNECTOR_ID,
    tool: "list",
    args: {},
    select: "$",
    intervalMinutes: 15
  });
  assert.equal(saved.sync?.createdCount, 1);
  assert.equal(saved.sync?.skippedCount, 1);
  assert.deepEqual(saved.sync?.createdTitles, ["Brand new"]);
  // Armed on save, then re-armed from the new lastSyncAt once the initial sync finishes.
  assert.deepEqual(scheduledMs, [15 * 60 * 1000, 15 * 60 * 1000]);

  failTool = true;
  await assert.rejects(service.run("src-2"), /Rate limit exceeded/);
  assert.equal(service.get("src-2")?.lastSyncStatus, "error");
  assert.equal(service.get("src-2")?.lastSyncMessage, "Rate limit exceeded");

  service.setEnabled("src-2", false);
  assert.equal(cleared, 3);
  assert.equal(service.get("src-2")?.enabled, false);

  service.remove("src-2");
  assert.equal(service.get("src-2"), null);
});

test("taskImportSourceService catches up overdue sources on launch and waits only the remaining time for others", async () => {
  const tasks = createFakeTaskStore();
  const store = createMemoryStore();
  const base: TaskImportSource = {
    id: "overdue",
    projectId: "proj-1",
    workspaceId: "ws-1",
    name: "Overdue",
    connectorId: CONNECTOR_ID,
    tool: "list",
    args: {},
    select: "$",
    column: null,
    intervalMinutes: 60,
    enabled: true,
    lastSyncAt: "2026-11-30T09:00:00.000Z",
    lastSyncStatus: "syncing",
    lastSyncMessage: null,
    lastImportedCount: 0,
    createdAt: "2026-11-29T09:00:00.000Z",
    updatedAt: "2026-11-30T09:00:00.000Z"
  };
  store.save(base);
  store.save({ ...base, id: "pending", name: "Pending", lastSyncAt: "2026-11-30T11:30:00.000Z", lastSyncStatus: "ok" });
  store.save({ ...base, id: "never", name: "Never synced", lastSyncAt: null, lastSyncStatus: "idle", createdAt: "2026-11-30T11:50:00.000Z" });
  store.save({ ...base, id: "paused", name: "Paused", enabled: false, lastSyncStatus: "ok" });
  store.save({ ...base, id: "manual", name: "Manual", intervalMinutes: null, lastSyncStatus: "ok" });

  const delays: number[] = [];
  const callbacks: (() => void)[] = [];
  const service = createTaskImportSourceService({
    store,
    connectors: createFakeConnectors(async () => ({ content: [{ type: "text", text: "[]" }] })),
    tasks: tasks.store,
    nextId: () => "unused",
    now: () => "2026-11-30T12:00:00.000Z",
    onChanged: () => {},
    timers: {
      setTimeout: (callback, ms) => {
        callbacks.push(callback);
        delays.push(ms);
        return callbacks.length;
      },
      clearTimeout: () => {}
    }
  });

  service.start();
  // Overdue syncs now; the others wait out the rest of their interval; paused and manual sources stay unscheduled.
  assert.deepEqual(delays, [0, 30 * 60 * 1000, 50 * 60 * 1000]);
  // A sync interrupted by quitting does not stay stuck on "syncing".
  assert.equal(service.get("overdue")?.lastSyncStatus, "idle");

  callbacks[0]?.();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(service.get("overdue")?.lastSyncStatus, "ok");
  assert.equal(service.get("overdue")?.lastSyncAt, "2026-11-30T12:00:00.000Z");
  // The finished sync re-arms a full interval from its new lastSyncAt.
  assert.deepEqual(delays.slice(3), [60 * 60 * 1000]);
  service.stop();
});

test("taskImportSourceService adopts a task created by hand for the same item instead of importing it again", async () => {
  const tasks = createFakeTaskStore();
  // Created earlier by a model through create_task: same system name and external id, but no connector id.
  await tasks.store.create("proj-1", "Fix OAuth refresh", serializeTaskDocument({
    source: { system: "linear", externalId: "LIN-1", url: null, connectorId: null, importSourceId: null },
    dueDate: null,
    body: "# Fix OAuth refresh\n"
  }));
  const service = createTaskImportSourceService({
    store: createMemoryStore(),
    connectors: createFakeConnectors(async () => ({
      content: [{ type: "text", text: JSON.stringify([{ id: "LIN-1", title: "Fix OAuth refresh" }, { id: "LIN-2", title: "Add dark theme polish" }]) }]
    })),
    tasks: tasks.store,
    nextId: () => "src-3",
    now: () => "2026-11-30T12:00:00.000Z",
    onChanged: () => {},
    timers: { setTimeout: () => 0, clearTimeout: () => {} }
  });

  const saved = await service.save({ projectId: "proj-1", workspaceId: "ws-1", name: "Linear", connectorId: CONNECTOR_ID, tool: "list", args: {}, select: "$" });
  assert.deepEqual(saved.sync?.createdTitles, ["Add dark theme polish"]);
  // The hand-made task now records the connector and source, so later syncs match it precisely.
  assert.equal(saved.sync?.updatedCount, 1);
  const adopted = parseTaskDocument(tasks.created[0]!.content).source;
  assert.deepEqual([adopted?.connectorId, adopted?.importSourceId], [CONNECTOR_ID, "src-3"]);
  service.stop();
});

test("taskImportSourceService updates tracked tasks from the source and completes them when the item closes", async () => {
  const tasks = createFakeTaskStore();
  let rows: unknown[] = [
    { id: "LIN-1", title: "Fix login", url: "https://linear.app/i/LIN-1", due: "2026-12-10T00:00:00Z", completed: false },
    { id: "LIN-2", title: "Already shipped", completed: true }
  ];
  const service = createTaskImportSourceService({
    store: createMemoryStore(),
    connectors: createFakeConnectors(async () => ({ content: [{ type: "text", text: JSON.stringify(rows) }] })),
    tasks: tasks.store,
    nextId: () => "src-4",
    now: () => "2026-11-30T12:00:00.000Z",
    onChanged: () => {},
    timers: { setTimeout: () => 0, clearTimeout: () => {} }
  });

  const first = await service.save({ projectId: "proj-1", workspaceId: "ws-1", name: "Linear", connectorId: CONNECTOR_ID, tool: "list", args: {}, select: "$" });
  // Items already closed in the source are not imported as new work.
  assert.deepEqual(first.sync?.createdTitles, ["Fix login"]);
  assert.equal(first.sync?.skippedCount, 1);
  const created = tasks.created[0]!;
  assert.equal(parseTaskDocument(created.content).dueDate, "2026-12-10");

  // Local notes survive; the source's title and due date win.
  created.content = created.content.replace("# Fix login\n", "# Fix login\n\nLocal notes.\n");
  rows = [{ id: "LIN-1", title: "Fix login on Safari", url: "https://linear.app/i/LIN-1", due: "2026-12-24", completed: false }];
  const second = await service.run("src-4");
  assert.equal(second.updatedCount, 1);
  assert.equal(second.createdCount, 0);
  const updated = parseTaskDocument(tasks.created[0]!.content);
  assert.equal(updated.dueDate, "2026-12-24");
  assert.match(updated.body, /^\n?# Fix login on Safari\n\nLocal notes\.\n$/);

  // Unchanged items are left alone.
  const third = await service.run("src-4");
  assert.deepEqual([third.updatedCount, third.skippedCount], [0, 1]);

  // Closing the item completes the task: moved under completed/ and into the Done column.
  rows = [{ id: "LIN-1", title: "Fix login on Safari", url: "https://linear.app/i/LIN-1", due: "2026-12-24", completed: true }];
  const fourth = await service.run("src-4");
  assert.equal(fourth.updatedCount, 1);
  assert.match(tasks.created[0]!.path, /^\.nora\/tasks\/completed\//);
  assert.equal(tasks.getBoard().taskPositions[tasks.created[0]!.path]?.sectionId, "done");
  service.stop();
});
