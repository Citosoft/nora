import type { DirectoryEntry, OrgDirectory } from "../types/directory.types";

const people = ({ roleCounts: { owner, admin, builder, member } }: DirectoryEntry): number => owner + admin + builder + member;

/** The operator's directory in D1. Its tables are created by `directory/migrations`. */
export function d1OrgDirectory(db: D1Database): OrgDirectory {
  const insert = (onConflict: "REPLACE" | "IGNORE", entry: DirectoryEntry, activeAt: string | null): D1PreparedStatement => {
    const { owner, admin, builder, member } = entry.roleCounts;
    return db.prepare(`INSERT OR ${onConflict} INTO organisations (org_id, name, created_at, owners_json, owner_count, admin_count, builder_count,
      member_count, library_items, turns_30d, ai_users_30d, tokens_30d, last_active_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(entry.orgId, entry.name, entry.createdAt, JSON.stringify(entry.owners), owner, admin, builder, member,
        entry.libraryItems, entry.turns30d, entry.aiUsers30d, entry.tokens30d, activeAt);
  };
  return {
    async save(entry, activeAt) {
      await db.batch([
        insert("REPLACE", entry, activeAt.toISOString()),
        db.prepare("INSERT OR REPLACE INTO organisation_days (org_id, day, people, library_items, turns_30d) VALUES (?, ?, ?, ?, ?)")
          .bind(entry.orgId, activeAt.toISOString().slice(0, 10), people(entry), entry.libraryItems, entry.turns30d)
      ]);
    },
    async addMissing(entry) {
      return (await insert("IGNORE", entry, null).run()).meta.changes > 0;
    },
    async remove(orgId) {
      await db.batch([
        db.prepare("DELETE FROM organisations WHERE org_id = ?").bind(orgId),
        db.prepare("DELETE FROM organisation_days WHERE org_id = ?").bind(orgId)
      ]);
    }
  };
}
