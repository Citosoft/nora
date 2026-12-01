import { z } from "zod";
import { connectorIdSchema } from "@shared/connectors/contracts";

export const taskImportSourcesChannel = "nora:task-imports:request";
export const taskImportSourcesChangedChannel = "nora:task-imports:changed";

export const TASK_IMPORT_SOURCE_NAME_MAX = 120;
export const TASK_IMPORT_SOURCE_SELECT_MAX = 4_000;
export const TASK_IMPORT_SOURCE_MAX_ITEMS_PER_RUN = 100;
export const TASK_IMPORT_SOURCE_MIN_INTERVAL_MINUTES = 5;
export const TASK_IMPORT_SOURCE_MAX_INTERVAL_MINUTES = 7 * 24 * 60;

/** What a source's JSONata select must return, as told to models and in validation errors. */
export const TASK_IMPORT_ITEM_SHAPE = "[{ id, title, details?, url?, column?, due?, completed? }]";
/** Field meanings for TASK_IMPORT_ITEM_SHAPE. */
export const TASK_IMPORT_ITEM_FIELDS = "id: stable id in the source system; due: YYYY-MM-DD or ISO date (null clears it); completed: true when the item is closed";

const id = z.string().trim().min(1).max(256);

export const taskImportSyncStatusSchema = z.enum(["idle", "syncing", "ok", "error"]);

/**
 * A saved import source. Deliberately not `.strict()`: it is persisted, so fields dropped in later versions are
 * stripped on load rather than discarding the whole store.
 */
export const taskImportSourceSchema = z.object({
  id,
  projectId: id,
  workspaceId: id,
  name: z.string().trim().min(1).max(TASK_IMPORT_SOURCE_NAME_MAX),
  connectorId: connectorIdSchema,
  tool: z.string().trim().min(1).max(256),
  args: z.record(z.string(), z.json()).default({}),
  select: z.string().trim().min(1).max(TASK_IMPORT_SOURCE_SELECT_MAX),
  column: z.string().trim().min(1).max(100).nullable().default(null),
  intervalMinutes: z.number().int().min(TASK_IMPORT_SOURCE_MIN_INTERVAL_MINUTES).max(TASK_IMPORT_SOURCE_MAX_INTERVAL_MINUTES).nullable().default(null),
  enabled: z.boolean().default(true),
  lastSyncAt: z.string().datetime().nullable().default(null),
  lastSyncStatus: taskImportSyncStatusSchema.default("idle"),
  lastSyncMessage: z.string().max(1_000).nullable().default(null),
  lastImportedCount: z.number().int().nonnegative().default(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export const taskImportSyncResultSchema = z.object({
  source: taskImportSourceSchema,
  matchedCount: z.number().int().nonnegative(),
  createdCount: z.number().int().nonnegative(),
  /** Existing tasks changed to match their item: title, due date, link or closed state. */
  updatedCount: z.number().int().nonnegative(),
  /** Items already up to date on the board, or closed items with no task to create. */
  skippedCount: z.number().int().nonnegative(),
  createdTitles: z.array(z.string())
}).strict();

export const taskImportRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("list"), projectId: id }).strict(),
  z.object({ kind: z.literal("run"), id }).strict(),
  z.object({ kind: z.literal("set-enabled"), id, enabled: z.boolean() }).strict(),
  z.object({ kind: z.literal("remove"), id }).strict()
]);

export const taskImportReplyValueSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("sources"), sources: z.array(taskImportSourceSchema) }).strict(),
  z.object({ kind: z.literal("sync"), result: taskImportSyncResultSchema }).strict(),
  z.object({ kind: z.literal("done") }).strict()
]);

export const taskImportReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), value: taskImportReplyValueSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);

export function formatTaskImportInterval(intervalMinutes: number | null): string {
  if (intervalMinutes === null) return "Manual sync";
  if (intervalMinutes < 60) return `Every ${intervalMinutes}m`;
  if (intervalMinutes === 60) return "Every hour";
  if (intervalMinutes === 24 * 60) return "Daily";
  if (intervalMinutes % (24 * 60) === 0) return `Every ${intervalMinutes / (24 * 60)}d`;
  if (intervalMinutes % 60 === 0) return `Every ${intervalMinutes / 60}h`;
  return `Every ${intervalMinutes}m`;
}
