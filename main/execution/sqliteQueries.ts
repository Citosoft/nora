import type { DatabaseSync, StatementSync } from "node:sqlite";
import { z } from "zod";
import { backgroundTaskSchema, conversationSchema, requestSchema, runSchema, timelineItemSchema } from "@shared/conversations/contracts";
import type { Conversation, ConversationSnapshot, TimelineItem, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import { workspacesOverlap } from "./workspaceConflict";
import { hasRestorableCheckpoint, listCheckpointRuns, loadCheckpoint, readCheckpointBlob } from "./checkpoints/storage";
import { readJsonRow } from "./sqliteRows";
import type { ConversationHeader, ConversationHistoryPage, ConversationSummary, HistoryQuery } from "@shared/types/conversation/queries.types";
import type { ConversationState, ExecutionState } from "@main/types/execution/store.types";
import { activeRunStates, isActiveRun } from "@shared/conversations/runActivity";
import { summarizeConversation } from "./summaries";
import { ExecutionCommandError } from "./errors";

const headSchema = z.object({ cursor: z.number().int().nonnegative(), json: z.string(), background_tasks: z.string() });
const backgroundTasksSchema = z.array(backgroundTaskSchema);
const idRowSchema = z.object({ id: z.string() });
const positionRowSchema = z.object({ position: z.number().int().positive(), json: z.string() });
const summaryRowSchema = z.object({ latest: z.string().nullable(), queuedCount: z.number().int().nonnegative(), pendingRequestCount: z.number().int().nonnegative() });
const outputRowSchema = z.object({ conversationId: z.string(), json: z.string() });
// These literals come exclusively from the domain enum, never command or provider input.
const activeSql = activeRunStates.map((state) => `'${state}'`).join(", ");

export class SqliteQueries {
  protected readonly statements = new Map<string, StatementSync>();
  constructor(protected readonly database: DatabaseSync) {}

  protected prepare(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) {
      statement = this.database.prepare(sql);
      this.statements.set(sql, statement);
    }
    return statement;
  }

  /** Full export/debug snapshot. Live engine paths deliberately use state/execution instead. */
  snapshot(conversationId: string): ConversationSnapshot | null {
    const head = this.head(conversationId);
    if (!head) return null;
    return { schemaVersion: 1, ...head,
      runs: this.prepare("SELECT json FROM conversation_runs WHERE conversation_id = ? ORDER BY position").all(conversationId).map((row) => readJsonRow(row, runSchema)),
      items: this.prepare("SELECT json FROM conversation_items WHERE conversation_id = ? ORDER BY position").all(conversationId).map((row) => readJsonRow(row, timelineItemSchema)),
      requests: this.prepare("SELECT json FROM conversation_requests WHERE conversation_id = ? ORDER BY position").all(conversationId).map((row) => readJsonRow(row, requestSchema)) };
  }
  snapshots(): ConversationSnapshot[] {
    return this.ids("SELECT id FROM conversation_heads ORDER BY rowid").flatMap((id) => {
      const snapshot = this.snapshot(id); return snapshot ? [snapshot] : [];
    });
  }
  private head(id: string) {
    const row = this.prepare("SELECT cursor, json, background_tasks FROM conversation_heads WHERE id = ?").get(id);
    if (!row) return null;
    const head = headSchema.parse(row);
    return {
      cursor: head.cursor,
      conversation: conversationSchema.parse(JSON.parse(head.json)),
      backgroundTasks: backgroundTasksSchema.parse(JSON.parse(head.background_tasks))
    };
  }
  private ids(sql: string): string[] { return this.prepare(sql).all().map((row) => idRowSchema.parse(row).id); }

  state(conversationId: string, runId?: string): ConversationState | null {
    const head = this.head(conversationId);
    if (!head) return null;
    const runs = this.prepare(`SELECT json FROM conversation_runs
      WHERE conversation_id = ? AND (state IN (${activeSql}, 'queued') OR id = ?) ORDER BY position`)
      .all(conversationId, runId ?? null).map((row) => readJsonRow(row, runSchema));
    const requests = this.prepare(`SELECT q.json FROM conversation_requests q JOIN conversation_runs r
      ON r.conversation_id = q.conversation_id AND r.id = q.run_id
      WHERE q.conversation_id = ? AND (r.state IN (${activeSql}, 'queued') OR r.id = ?) ORDER BY q.position`)
      .all(conversationId, runId ?? null).map((row) => readJsonRow(row, requestSchema));
    return { ...head, runs, requests };
  }
  activeStates(): ConversationState[] {
    return this.ids(`SELECT h.id FROM conversation_heads h WHERE EXISTS
      (SELECT 1 FROM conversation_runs r WHERE r.conversation_id = h.id AND r.state IN (${activeSql})) ORDER BY h.rowid`)
      .flatMap((id) => { const state = this.state(id); return state ? [state] : []; });
  }
  pendingRequestStates(): ConversationState[] {
    return this.ids(`SELECT DISTINCT q.conversation_id AS id FROM conversation_requests q
      WHERE q.status IN ('pending', 'responding') AND EXISTS
      (SELECT 1 FROM conversation_runs r WHERE r.conversation_id = q.conversation_id AND r.state IN (${activeSql}))`)
      .flatMap((id) => { const state = this.state(id); return state ? [state] : []; });
  }
  hasBackgroundActivity(conversationId: string): boolean {
    // Live background tasks clear when the work or process ends; historical `unconfirmed` items are terminal.
    if (this.prepare("SELECT 1 FROM conversation_heads WHERE id = ? AND json_array_length(background_tasks) > 0 LIMIT 1").get(conversationId)) {
      return true;
    }
    return !!this.prepare(`SELECT 1 FROM conversation_items WHERE conversation_id = ?
      AND json_extract(json, '$.kind') IN ('tool', 'subagent')
      AND json_extract(json, '$.state') = 'running' LIMIT 1`).get(conversationId);
  }
  execution(conversationId: string, runId: string): ExecutionState | null {
    const state = this.state(conversationId, runId);
    if (!state) return null;
    const items = this.prepare("SELECT json FROM conversation_items WHERE conversation_id = ? AND run_id = ? ORDER BY position")
      .all(conversationId, runId).map((row) => readJsonRow(row, timelineItemSchema));
    return { ...state, items };
  }
  item(conversationId: string, itemId: string) {
    const row = this.prepare("SELECT json FROM conversation_items WHERE conversation_id = ? AND id = ?").get(conversationId, itemId);
    return row ? readJsonRow(row, timelineItemSchema) : null;
  }
  request(conversationId: string, requestId: string) {
    const row = this.prepare("SELECT json FROM conversation_requests WHERE conversation_id = ? AND id = ?").get(conversationId, requestId);
    return row ? readJsonRow(row, requestSchema) : null;
  }
  checkpoint(conversationId: string, runId: string) {
    return loadCheckpoint(this.database, conversationId, runId);
  }
  checkpointReservations(): WorkspaceRef[] {
    return this.prepare(`SELECT DISTINCT h.id, h.json FROM conversation_heads h JOIN turn_checkpoints c ON c.conversation_id = h.id
      JOIN effects e ON json_extract(e.json, '$.conversationId') = c.conversation_id AND json_extract(e.json, '$.runId') = c.run_id
      WHERE json_extract(e.json, '$.status') IN ('pending', 'claimed') AND (
        (json_extract(e.json, '$.action.kind') = 'review' AND c.baseline_ready = 1
          AND json_extract(c.json, '$.continuity') = 'intact' AND json_extract(c.json, '$.final') IS NULL)
        OR json_extract(e.json, '$.action.kind') = 'undo')`).all()
      .map((row) => readJsonRow(row, conversationSchema).workspace);
  }
  restorableCheckpoint(conversationId: string, runId: string): boolean {
    return hasRestorableCheckpoint(this.database, conversationId, runId);
  }
  checkpointRuns(conversationId: string) {
    return listCheckpointRuns(this.database, conversationId);
  }
  checkpointBlob(hash: string): Buffer | null {
    return readCheckpointBlob(this.database, hash);
  }
  writers(workspace: WorkspaceRef): string[] {
    return this.prepare(`SELECT h.id, h.json FROM conversation_heads h WHERE h.access = 'write'
      AND (EXISTS (SELECT 1 FROM conversation_runs r WHERE r.conversation_id = h.id AND r.state IN (${activeSql}))
        OR EXISTS (SELECT 1 FROM turn_checkpoints c JOIN effects e ON json_extract(e.json, '$.conversationId') = c.conversation_id
          AND json_extract(e.json, '$.runId') = c.run_id WHERE c.conversation_id = h.id
          AND c.baseline_ready = 1 AND json_extract(e.json, '$.action.kind') = 'review'
          AND json_extract(e.json, '$.status') IN ('pending', 'claimed')))`)
      .all().filter((row) => workspacesOverlap(readJsonRow(row, conversationSchema).workspace, workspace))
      .map((row) => idRowSchema.parse(row).id);
  }
  maintenanceConversations(scope: "workers" | "claude" | "all"): Conversation[] {
    const scopeFilter = scope === "workers" ? "AND json_extract(json, '$.source.kind') = 'worker'"
      : scope === "claude" ? "AND json_extract(json, '$.provider.kind') = 'claude'" : "";
    return this.prepare(`SELECT json FROM conversation_heads
      WHERE json_extract(json, '$.archivedAt') IS NULL AND NOT coalesce(json_extract(json, '$.queuePaused'), 0) ${scopeFilter}
      ORDER BY rowid`).all().map((row) => readJsonRow(row, conversationSchema));
  }

  summaries(projectId?: string): ConversationSummary[] {
    const statement = this.prepare(`SELECT h.json,
      (SELECT r.json FROM conversation_runs r WHERE r.conversation_id = h.id
        ORDER BY CASE WHEN r.state IN (${activeSql}) THEN 0 WHEN r.state = 'queued' THEN 2 ELSE 1 END,
          r.position DESC LIMIT 1) AS latest,
      (SELECT count(*) FROM conversation_runs r WHERE r.conversation_id = h.id AND r.state = 'queued') AS queuedCount,
      (SELECT count(*) FROM conversation_requests q WHERE q.conversation_id = h.id AND q.status = 'pending') AS pendingRequestCount
      FROM conversation_heads h ${projectId === undefined ? "" : "WHERE h.project_id = ?"} ORDER BY h.rowid`);
    const rows = projectId === undefined ? statement.iterate() : statement.iterate(projectId);
    return Array.from(rows, (row) => {
      const { latest, queuedCount, pendingRequestCount } = summaryRowSchema.parse(row);
      const conversation = readJsonRow(row, conversationSchema);
      const runs = latest === null ? [] : [runSchema.parse(JSON.parse(latest))];
      return { ...summarizeConversation({ conversation, runs, requests: [] }), queuedCount, pendingRequestCount };
    });
  }
  outputItems(projectId: string, limit: number): { conversationId: string; item: TimelineItem }[] {
    const rows = this.prepare(`SELECT i.conversation_id AS conversationId, i.json FROM conversation_items i
      JOIN conversation_heads h ON h.id = i.conversation_id WHERE h.project_id = ? AND (
        (json_extract(i.json, '$.kind') = 'tool' AND json_extract(i.json, '$.details.outputFiles') IS NOT NULL)
        OR (json_extract(i.json, '$.kind') = 'review' AND json_extract(i.json, '$.result.scope') = 'turn'))
      ORDER BY i.rowid DESC LIMIT ?`).all(projectId, limit);
    return rows.reverse().map((row) => ({ conversationId: outputRowSchema.parse(row).conversationId, item: readJsonRow(row, timelineItemSchema) }));
  }

  header(conversationId: string): ConversationHeader | null {
    const state = this.state(conversationId);
    return state ? { schemaVersion: 1, cursor: state.cursor, conversation: state.conversation,
      activeRuns: state.runs.filter(isActiveRun), queuedRuns: state.runs.filter((run) => run.state === "queued"),
      pendingRequests: state.requests.filter((request) => request.status === "pending" || request.status === "responding"),
      backgroundTasks: state.backgroundTasks } : null;
  }
  history(query: HistoryQuery): ConversationHistoryPage {
    const limit = query.limit ?? 100;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) throw new ExecutionCommandError("invalid", "History page size must be between 1 and 200");
    if (query.before !== undefined && (!Number.isSafeInteger(query.before) || query.before < 1)) throw new ExecutionCommandError("cursor", "History position must be a positive integer");
    const head = this.head(query.conversationId);
    if (!head) throw new ExecutionCommandError("missing", "Conversation does not exist");
    const table = query.scope === "timeline" ? "conversation_items" : "conversation_runs";
    const rows = this.prepare(`SELECT position, json FROM ${table} WHERE conversation_id = ? AND position < ? ORDER BY position DESC LIMIT ?`)
      .all(query.conversationId, query.before ?? Number.MAX_SAFE_INTEGER, limit + 1).map((row) => positionRowSchema.parse(row));
    const more = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    const base = { schemaVersion: 1 as const, conversationId: query.conversationId, cursor: head.cursor,
      nextBefore: more ? page[0].position : null };
    return query.scope === "timeline" ? { ...base, scope: "timeline", items: page.map((row) => readJsonRow(row, timelineItemSchema)) }
      : { ...base, scope: "runs", runs: page.map((row) => readJsonRow(row, runSchema)) };
  }
}
