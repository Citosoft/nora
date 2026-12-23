import type { SqlDatabase } from "../types/core.types";
import { text } from "./rows";

/**
 * One SQLite database per org. Migrations are append-only: never edit a shipped step, add a new one. Bodies of
 * library versions live in `blobs`, addressed by content hash, so a later blob store (R2, S3, disk) can replace the
 * table without touching version rows.
 */
const MIGRATIONS: readonly string[] = [
  `CREATE TABLE org (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at TEXT NOT NULL,
     created_by TEXT NOT NULL
   );
   CREATE TABLE members (
     user_id TEXT PRIMARY KEY,
     email TEXT,
     name TEXT,
     role TEXT NOT NULL,
     joined_at TEXT NOT NULL
   );
   CREATE TABLE invites (
     id TEXT PRIMARY KEY,
     code_hash TEXT NOT NULL UNIQUE,
     role TEXT NOT NULL,
     email_domain TEXT,
     created_by TEXT NOT NULL,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     max_uses INTEGER NOT NULL,
     uses INTEGER NOT NULL DEFAULT 0,
     revoked_at TEXT
   );
   CREATE TABLE library_items (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,
     name TEXT NOT NULL,
     description TEXT NOT NULL,
     publisher_id TEXT NOT NULL,
     latest_version INTEGER NOT NULL,
     requirements_json TEXT NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE TABLE library_versions (
     item_id TEXT NOT NULL,
     version INTEGER NOT NULL,
     content_hash TEXT NOT NULL,
     published_by TEXT NOT NULL,
     published_at TEXT NOT NULL,
     PRIMARY KEY (item_id, version)
   );
   CREATE TABLE installs (
     item_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     version INTEGER NOT NULL,
     installed_at TEXT NOT NULL,
     PRIMARY KEY (item_id, user_id)
   );
   CREATE TABLE blobs (
     content_hash TEXT PRIMARY KEY,
     body TEXT NOT NULL
   );
   CREATE TABLE approvals (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     message TEXT NOT NULL,
     requested_by TEXT NOT NULL,
     approver_json TEXT NOT NULL,
     source_json TEXT NOT NULL,
     status TEXT NOT NULL,
     created_at TEXT NOT NULL,
     expires_at TEXT NOT NULL,
     response_json TEXT
   );
   CREATE INDEX approvals_pending ON approvals (status, expires_at);
   CREATE TABLE activity (
     seq INTEGER PRIMARY KEY AUTOINCREMENT,
     at TEXT NOT NULL,
     actor_id TEXT,
     payload_json TEXT NOT NULL
   );`,
  `ALTER TABLE approvals ADD COLUMN attachments_json TEXT NOT NULL DEFAULT '[]';`,
  `CREATE TABLE org_policy (
     singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
     rules_json TEXT NOT NULL,
     webhook_json TEXT,
     updated_at TEXT NOT NULL,
     updated_by TEXT NOT NULL
   );`,
  // One row per finished agent turn. WITHOUT ROWID so the (user_id, record_id) key that deduplicates retried uploads
  // is the table itself rather than a second index, keeping each insert to two rows written (table and day index).
  `CREATE TABLE usage_records (
     user_id TEXT NOT NULL,
     record_id TEXT NOT NULL,
     started_at TEXT NOT NULL,
     finished_at TEXT NOT NULL,
     day TEXT NOT NULL,
     outcome TEXT NOT NULL,
     origin TEXT NOT NULL,
     bot_name TEXT,
     provider TEXT NOT NULL,
     model TEXT,
     input_tokens INTEGER,
     output_tokens INTEGER,
     cached_input_tokens INTEGER,
     cost_amount REAL,
     cost_currency TEXT,
     category TEXT NOT NULL,
     summary TEXT,
     duration_ms INTEGER NOT NULL,
     tools_json TEXT NOT NULL,
     PRIMARY KEY (user_id, record_id)
   ) WITHOUT ROWID;
   CREATE INDEX usage_records_day ON usage_records (day);`,
  // Null (and a missing policy row) means DEFAULT_USAGE_MEMBER_VIEW, so existing orgs need no backfill. A null
  // bot_avatar_json is a record with no bot avatar.
  `ALTER TABLE org_policy ADD COLUMN usage_member_view TEXT;
   ALTER TABLE usage_records ADD COLUMN bot_avatar_json TEXT;`,
  `CREATE TABLE shared_threads (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     owner_id TEXT NOT NULL,
     bot_name TEXT,
     bot_avatar_json TEXT,
     status TEXT NOT NULL,
     latest_seq INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE TABLE shared_thread_participants (
     thread_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     role TEXT NOT NULL,
     added_by TEXT NOT NULL,
     added_at TEXT NOT NULL,
     last_read_seq INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (thread_id, user_id)
   );
   CREATE INDEX shared_thread_participants_user ON shared_thread_participants (user_id, thread_id);
   CREATE TABLE shared_thread_messages (
     thread_id TEXT NOT NULL,
     seq INTEGER NOT NULL,
     client_msg_id TEXT NOT NULL,
     author_kind TEXT NOT NULL,
     author_user_id TEXT,
     author_name TEXT NOT NULL,
     bot_avatar_json TEXT,
     body TEXT NOT NULL,
     mentions_json TEXT NOT NULL DEFAULT '[]',
     created_at TEXT NOT NULL,
     PRIMARY KEY (thread_id, seq),
     UNIQUE (thread_id, client_msg_id)
   );`,
  `ALTER TABLE invites ADD COLUMN email TEXT;`
];

export function migrate(db: SqlDatabase): void {
  db.run("CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL)");
  const current = db.all("SELECT value FROM schema_meta WHERE key = 'version'")[0]?.["value"];
  const applied = typeof current === "number" ? current : 0;
  for (let index = applied; index < MIGRATIONS.length; index += 1) {
    const step = MIGRATIONS[index];
    if (step === undefined) break;
    db.transaction(() => {
      for (const statement of splitStatements(step)) db.run(statement);
      db.run("INSERT INTO schema_meta (key, value) VALUES ('version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", index + 1);
    });
  }
}

/** Every table holding an org's data, read from the database itself so a table added later is never missed. A leading underscore marks the platform's own. */
export function orgDataTables(db: SqlDatabase): string[] {
  return db.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'schema_meta'
    AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_*' ORDER BY name`).map((row) => text(row, "name"));
}

/** Erases everything an org stored, keeping only the schema version. */
export function eraseOrgData(db: SqlDatabase): void {
  for (const table of orgDataTables(db)) db.run(`DELETE FROM "${table}"`);
  db.run("DELETE FROM schema_meta WHERE key <> 'version'");
}

function splitStatements(step: string): string[] {
  return step.split(";").map((statement) => statement.trim()).filter((statement) => statement.length > 0);
}
