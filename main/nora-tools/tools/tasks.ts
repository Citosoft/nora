import { taskMarkdownLink } from "@shared/taskLink";
import { connectorIdSchema } from "@shared/connectors/contracts";
import {
  formatTaskImportInterval,
  TASK_IMPORT_ITEM_FIELDS,
  TASK_IMPORT_ITEM_SHAPE,
  TASK_IMPORT_SOURCE_MAX_INTERVAL_MINUTES,
  TASK_IMPORT_SOURCE_MIN_INTERVAL_MINUTES,
  TASK_IMPORT_SOURCE_NAME_MAX,
  TASK_IMPORT_SOURCE_SELECT_MAX
} from "@shared/tasks/importSources";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { runTool } from "./result";
import type { TaskSource } from "@shared/types/tasks/taskSource.types";
import { normalizeTaskDueDate } from "@shared/tasks/taskDueDate";

/** Task origin for tool output, e.g. "; source Linear LIN-3 <https://…>"; empty for tasks created in Nora. */
function describeSource(source: TaskSource | null): string {
  if (!source) return "";
  return `; source ${source.system}${source.externalId ? ` ${source.externalId}` : ""}${source.url ? ` <${source.url}>` : ""}`;
}

export function registerTaskTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("list_tasks", { ...NORA_TOOLS.list_tasks, annotations: { readOnlyHint: true, openWorldHint: false } }, () => runTool(async () => {
    const tasks = await deps.tasks.list(context);
    if (!tasks.length) return "This workspace's task board is empty.";
    return tasks.map((task) => `- ${taskMarkdownLink(task.title, task.link)} (id ${task.id}; path ${task.path}); column ${task.column}${task.completed ? "; completed" : ""}${task.dueDate ? `; due ${task.dueDate}` : ""}${describeSource(task.source)}`).join("\n");
  }));
  server.registerTool("create_task", { ...NORA_TOOLS.create_task,
    inputSchema: {
      title: z.string().trim().min(1).max(200).describe("Short task title"),
      details: z.string().trim().max(20_000).optional().describe("Markdown body: goal, context and definition of done"),
      column: z.string().trim().min(1).max(100).optional().describe("Optional target column id or title from list_tasks, e.g. todo or In Progress"),
      source_system: z.string().trim().min(1).max(200).optional().describe("When the task tracks an item in another system, that system's name, e.g. Linear or Jira"),
      external_id: z.string().trim().min(1).max(512).optional().describe("The item's id in source_system; Nora refuses a second task for the same item"),
      source_url: z.string().trim().url().max(2_000).optional().describe("Link to the item in source_system"),
      due_date: z.string().trim().optional().describe("Optional due date as YYYY-MM-DD")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(async () => {
    if (!input.source_system && (input.external_id || input.source_url)) {
      throw new Error("Pass source_system with external_id or source_url so the task records which system the item came from.");
    }
    const dueDate = input.due_date ? normalizeTaskDueDate(input.due_date) : null;
    if (input.due_date && !dueDate) throw new Error(`"${input.due_date}" is not a valid due date. Use YYYY-MM-DD.`);
    const task = await deps.tasks.create({
      title: input.title,
      ...(dueDate ? { dueDate } : {}),
      ...(input.details ? { details: input.details } : {}),
      ...(input.column ? { column: input.column } : {}),
      ...(input.source_system ? { source: {
        system: input.source_system,
        ...(input.external_id ? { externalId: input.external_id } : {}),
        ...(input.source_url ? { url: input.source_url } : {})
      } } : {})
    }, context);
    return `Created task ${taskMarkdownLink(task.title, task.link)} (id ${task.id}) at ${task.path} in ${task.column}.\nInclude this Markdown link in your reply when telling the user you created the task.`;
  }));
  const taskIdSchema = { id: z.string().trim().min(1).max(1024).describe("Stable task id from list_tasks or the task handoff") };
  server.registerTool("read_task", { ...NORA_TOOLS.read_task, inputSchema: taskIdSchema,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(async () => {
    const { task, content } = await deps.tasks.read(input.id, context);
    return `${taskMarkdownLink(task.title, task.link)} (id ${task.id}); column ${task.column}; ${task.completed ? "completed" : "incomplete"}${task.dueDate ? `; due ${task.dueDate}` : ""}${describeSource(task.source)}\n\n${content}`;
  }));
  for (const name of ["start_task", "finish_task"] as const) {
    server.registerTool(name, { ...NORA_TOOLS[name], inputSchema: taskIdSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    }, (input) => runTool(async () => {
      const task = await (name === "start_task" ? deps.tasks.start : deps.tasks.finish)(input.id, context);
      return `${taskMarkdownLink(task.title, task.link)} (id ${task.id}); column ${task.column}; ${task.completed ? "completed" : "incomplete"}.`;
    }));
  }
  server.registerTool("move_task", { ...NORA_TOOLS.move_task,
    inputSchema: {
      path: z.string().min(1).max(1024).describe("Task path from list_tasks, e.g. .nora/tasks/fix-login-abc.md"),
      column: z.string().min(1).max(100).describe("Column id or title, e.g. in-progress or Done")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, (input) => runTool(async () => {
    const task = await deps.tasks.move(input.path, input.column, context);
    return `Moved ${taskMarkdownLink(task.title, task.link)} to ${task.column}.`;
  }));
}

/** Nora-only tools for configuring direct-MCP repeatable task import sources (runs without an LLM on repeat). */
export function registerTaskImportSourceTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("list_task_import_sources", {
    ...NORA_TOOLS.list_task_import_sources,
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, () => runTool(() => {
    const sources = deps.taskImportSources.list(context);
    if (!sources.length) return "This workspace has no automated task import sources yet.";
    return sources.map((source) => {
      const parts = [
        `id ${source.id}`,
        `connector ${source.connectorId}`,
        `tool ${source.tool}`,
        formatTaskImportInterval(source.intervalMinutes),
        source.enabled ? "enabled" : "paused",
        `${source.lastImportedCount} new on last sync`,
        source.lastSyncStatus === "error" && source.lastSyncMessage
          ? `last error: ${source.lastSyncMessage}`
          : source.lastSyncAt
            ? `last sync ${source.lastSyncAt}`
            : "never synced"
      ];
      return `- ${source.name} (${parts.join("; ")})`;
    }).join("\n");
  }));

  server.registerTool("save_task_import_source", {
    ...NORA_TOOLS.save_task_import_source,
    inputSchema: {
      id: z.string().trim().min(1).max(256).optional().describe("Existing source id from list_task_import_sources to update; omit to create a new one"),
      name: z.string().trim().min(1).max(TASK_IMPORT_SOURCE_NAME_MAX).describe("Short display name shown in the Tasks hub, e.g. Linear Core sprint"),
      connector_id: connectorIdSchema.describe("Connector UUID from the prompt or list_connector_tools"),
      tool: z.string().trim().min(1).max(256).describe("Exact MCP tool name on the connector, from list_connector_tools"),
      args: z.record(z.string(), z.json()).default({}).describe("JSON arguments passed directly to the connector MCP tool on each sync"),
      select: z.string().trim().min(1).max(TASK_IMPORT_SOURCE_SELECT_MAX)
        .describe(`JSONata expression evaluated against the tool output (same shape sample_connector_tool shows). Must return ${TASK_IMPORT_ITEM_SHAPE} (${TASK_IMPORT_ITEM_FIELDS}). Scope it, or the args, to items belonging to this workspace.`),
      column: z.string().trim().min(1).max(100).nullable().optional().describe("Optional default target board column id or title"),
      interval_minutes: z.number().int().min(TASK_IMPORT_SOURCE_MIN_INTERVAL_MINUTES).max(TASK_IMPORT_SOURCE_MAX_INTERVAL_MINUTES).nullable().optional()
        .describe("Automatic sync cadence in minutes (5..10080), or null for manual one-click sync only"),
      enabled: z.boolean().optional().describe("Whether automatic interval sync is active (default true)"),
      sync_now: z.boolean().optional().describe("Run a direct MCP sync immediately after saving (default true) to verify the select expression and import matching tasks")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
  }, (input) => runTool(async () => {
    const { source, sync } = await deps.taskImportSources.save({
      ...(input.id ? { id: input.id } : {}),
      name: input.name,
      connectorId: input.connector_id,
      tool: input.tool,
      args: input.args,
      select: input.select,
      ...(input.column !== undefined ? { column: input.column } : {}),
      ...(input.interval_minutes !== undefined ? { intervalMinutes: input.interval_minutes } : {}),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.sync_now !== undefined ? { syncNow: input.sync_now } : {})
    }, context);
    const schedule = formatTaskImportInterval(source.intervalMinutes);
    if (!sync) {
      return `Saved task import source "${source.name}" (id ${source.id}, ${schedule}, ${source.enabled ? "enabled" : "paused"}). It now appears under Automated syncs in the Tasks hub.`;
    }
    const createdList = sync.createdTitles.length
      ? `\nImported:\n${sync.createdTitles.map((title) => `- ${title}`).join("\n")}`
      : "";
    return `Saved and synced "${source.name}" (id ${source.id}, ${schedule}, ${source.enabled ? "enabled" : "paused"}): matched ${sync.matchedCount}, created ${sync.createdCount}, updated ${sync.updatedCount}, unchanged ${sync.skippedCount}.${createdList}\nIt now appears under Automated syncs in the Tasks hub and runs directly via MCP without an LLM.`;
  }));

  server.registerTool("run_task_import_source", {
    ...NORA_TOOLS.run_task_import_source,
    inputSchema: {
      id: z.string().trim().min(1).max(256).describe("Task import source id from list_task_import_sources")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }
  }, (input) => runTool(async () => {
    const sync = await deps.taskImportSources.run(input.id, context);
    return `Synced "${sync.source.name}": matched ${sync.matchedCount}, created ${sync.createdCount}, updated ${sync.updatedCount}, unchanged ${sync.skippedCount}.`;
  }));

  server.registerTool("remove_task_import_source", {
    ...NORA_TOOLS.remove_task_import_source,
    inputSchema: {
      id: z.string().trim().min(1).max(256).describe("Task import source id from list_task_import_sources")
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }
  }, (input) => runTool(() => {
    const removed = deps.taskImportSources.remove(input.id, context);
    return `Removed task import source "${removed.name}" (id ${removed.id}).`;
  }));
}
