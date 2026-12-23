-- Organisations created before this list began are added by `directory/catchUp.mjs`. When they were last used is not
-- known, so last_active_at becomes nullable: null means no use has been recorded since the list began.
CREATE TABLE organisations_next (
  org_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  owners_json TEXT NOT NULL,
  owner_count INTEGER NOT NULL,
  admin_count INTEGER NOT NULL,
  builder_count INTEGER NOT NULL,
  member_count INTEGER NOT NULL,
  library_items INTEGER NOT NULL,
  turns_30d INTEGER NOT NULL,
  ai_users_30d INTEGER NOT NULL,
  tokens_30d INTEGER NOT NULL,
  last_active_at TEXT
);
INSERT INTO organisations_next (org_id, name, created_at, owners_json, owner_count, admin_count, builder_count, member_count,
  library_items, turns_30d, ai_users_30d, tokens_30d, last_active_at)
SELECT org_id, name, created_at, owners_json, owner_count, admin_count, builder_count, member_count,
  library_items, turns_30d, ai_users_30d, tokens_30d, last_active_at FROM organisations;
DROP TABLE organisations;
ALTER TABLE organisations_next RENAME TO organisations;
