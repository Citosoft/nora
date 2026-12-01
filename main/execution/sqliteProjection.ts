import type { DatabaseSync, StatementSync } from "node:sqlite";
import type { ConversationEvent } from "@shared/types/conversation/contracts.types";

const cachedStatements = new WeakMap<DatabaseSync, Map<string, StatementSync>>();

function prepare(database: DatabaseSync, sql: string): StatementSync {
  let cache = cachedStatements.get(database);
  if (!cache) {
    cache = new Map();
    cachedStatements.set(database, cache);
  }
  let statement = cache.get(sql);
  if (!statement) {
    statement = database.prepare(sql);
    cache.set(sql, statement);
  }
  return statement;
}

/** Apply validated journal events without rewriting unrelated messages or turns. */
export function projectSqliteEvent(database: DatabaseSync, event: ConversationEvent): void {
  const { conversationId, cursor, payload } = event;
  switch (payload.kind) {
    case "conversation": {
      const { conversation } = payload;
      prepare(database, `INSERT INTO conversation_heads(id, cursor, project_id, checkout_id, access, json, background_tasks) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET cursor = excluded.cursor, project_id = excluded.project_id,
          checkout_id = excluded.checkout_id, access = excluded.access, json = excluded.json`)
        .run(conversationId, cursor, conversation.workspace.projectId, conversation.workspace.checkoutId,
          conversation.workspace.access, JSON.stringify(conversation), "[]");
      return;
    }
    case "run":
      prepare(database, `INSERT INTO conversation_runs(conversation_id, id, state, json) VALUES (?, ?, ?, ?)
        ON CONFLICT(conversation_id, id) DO UPDATE SET state = excluded.state, json = excluded.json`)
        .run(conversationId, payload.run.id, payload.run.state, JSON.stringify(payload.run));
      break;
    case "remove-run":
      prepare(database, "DELETE FROM conversation_runs WHERE conversation_id = ? AND id = ?").run(conversationId, payload.runId);
      break;
    case "item":
      prepare(database, `INSERT INTO conversation_items(conversation_id, id, run_id, json) VALUES (?, ?, ?, ?)
        ON CONFLICT(conversation_id, id) DO UPDATE SET json = excluded.json`)
        .run(conversationId, payload.item.id, payload.item.runId, JSON.stringify(payload.item));
      break;
    case "request":
      prepare(database, `INSERT INTO conversation_requests(conversation_id, id, run_id, status, json) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(conversation_id, id) DO UPDATE SET status = excluded.status, json = excluded.json`)
        .run(conversationId, payload.request.id, payload.request.runId, payload.request.status, JSON.stringify(payload.request));
      break;
    case "background-tasks": {
      const result = prepare(database, "UPDATE conversation_heads SET cursor = ?, background_tasks = ? WHERE id = ?")
        .run(cursor, JSON.stringify(payload.tasks), conversationId);
      if (result.changes !== 1) throw new Error("Conversation must exist before its activity");
      return;
    }
  }
  const result = prepare(database, "UPDATE conversation_heads SET cursor = ? WHERE id = ?").run(cursor, conversationId);
  if (result.changes !== 1) throw new Error("Conversation must exist before its activity");
}
