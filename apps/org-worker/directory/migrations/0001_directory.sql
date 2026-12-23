-- Nora Cloud's own list of its organisations, read by Citosoft's private staff site. Self-hosted servers have no such
-- database and report nothing. It holds sizes and who to contact, never what an organisation shares or writes.
CREATE TABLE organisations (
  org_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  -- JSON array of { "name": string | null, "email": string | null }. Owners only.
  owners_json TEXT NOT NULL,
  owner_count INTEGER NOT NULL,
  admin_count INTEGER NOT NULL,
  builder_count INTEGER NOT NULL,
  member_count INTEGER NOT NULL,
  library_items INTEGER NOT NULL,
  -- AI turns finished in the last 30 days, and how many members ran them.
  turns_30d INTEGER NOT NULL,
  ai_users_30d INTEGER NOT NULL,
  tokens_30d INTEGER NOT NULL,
  -- When a member's app last used the organisation, to within an hour.
  last_active_at TEXT NOT NULL
);

-- One row per organisation per day it was used, for growth over time.
CREATE TABLE organisation_days (
  org_id TEXT NOT NULL,
  day TEXT NOT NULL,
  people INTEGER NOT NULL,
  library_items INTEGER NOT NULL,
  turns_30d INTEGER NOT NULL,
  PRIMARY KEY (org_id, day)
);
