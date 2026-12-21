import { ORG_LIMITS } from "@shared/org-server/constants";
import { orgRoleSchema } from "@shared/org-server/roles";
import { text } from "./rows";
import type { OrgSummary } from "@shared/types/org-server/organizations.types";
import type { MembershipIndexUpdate, SqlDatabase } from "../types/core.types";

/**
 * One small database per user listing the orgs they belong to, so `GET /v1/orgs` needs no cross-org query. Org
 * databases are the source of truth: names here can lag a rename until the user next joins or changes role, and
 * entries for orgs that no longer recognise the user are pruned when detected.
 */
export function createUserIndex(db: SqlDatabase) {
  db.run(`CREATE TABLE IF NOT EXISTS user_orgs (
    org_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    joined_at TEXT NOT NULL
  )`);
  return {
    list(): OrgSummary[] {
      return db.all("SELECT * FROM user_orgs ORDER BY joined_at LIMIT ?", ORG_LIMITS.orgsPerUser).map((row) => ({
        id: text(row, "org_id"),
        name: text(row, "name"),
        role: orgRoleSchema.parse(text(row, "role")),
        joinedAt: text(row, "joined_at")
      }));
    },
    count(): number {
      const value = db.all("SELECT COUNT(*) AS count FROM user_orgs")[0]?.["count"];
      return typeof value === "number" ? value : 0;
    },
    apply(updates: readonly MembershipIndexUpdate[]): void {
      db.transaction(() => {
        for (const update of updates) {
          if (update.kind === "remove") db.run("DELETE FROM user_orgs WHERE org_id = ?", update.orgId);
          else db.run(`INSERT INTO user_orgs (org_id, name, role, joined_at) VALUES (?, ?, ?, ?)
            ON CONFLICT (org_id) DO UPDATE SET name = excluded.name, role = excluded.role`, update.orgId, update.name, update.role, update.joinedAt);
        }
      });
    }
  };
}
