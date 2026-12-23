import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { SqlDatabase } from "../types/core.types";
import type { CatchUpResult, DirectoryEntry, DirectoryReporter, DirectoryReporterDeps } from "../types/directory.types";
import type { OrgContext } from "./context";
import { metaNumber, setMetaNumber } from "./meta";
import { integer, nullableText, text } from "./rows";

const REPORT_INTERVAL_MS = 60 * 60 * 1000;
const USAGE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const REMOVE_ATTEMPTS = 3;
const REPORTED_AT_KEY = "directory_reported_at";

export function directoryEntry(context: OrgContext): DirectoryEntry | null {
  const org = context.db.all("SELECT * FROM org")[0];
  if (org === undefined) return null;
  const count = (role: OrgRole): number =>
    integer(context.db.all("SELECT COUNT(*) AS count FROM members WHERE role = ?", role)[0] ?? { count: 0 }, "count");
  const since = new Date(context.clock.now().getTime() - USAGE_WINDOW_MS).toISOString().slice(0, 10);
  const usage = context.db.all(`SELECT COUNT(*) AS turns, COUNT(DISTINCT user_id) AS users,
    COALESCE(SUM(COALESCE(input_tokens, 0) + COALESCE(output_tokens, 0)), 0) AS tokens FROM usage_records WHERE day > ?`, since)[0] ?? { turns: 0, users: 0, tokens: 0 };
  return {
    orgId: text(org, "id"),
    name: text(org, "name"),
    createdAt: text(org, "created_at"),
    owners: context.db.all("SELECT name, email FROM members WHERE role = 'owner' ORDER BY joined_at")
      .map((row) => ({ name: nullableText(row, "name"), email: nullableText(row, "email") })),
    roleCounts: { owner: count("owner"), admin: count("admin"), builder: count("builder"), member: count("member") },
    libraryItems: integer(context.db.all("SELECT COUNT(*) AS count FROM library_items")[0] ?? { count: 0 }, "count"),
    turns30d: integer(usage, "turns"),
    aiUsers30d: integer(usage, "users"),
    tokens30d: integer(usage, "tokens")
  };
}

export function directoryReportedAt(db: SqlDatabase): number {
  return metaNumber(db, REPORTED_AT_KEY) ?? 0;
}

export function setDirectoryReportedAt(db: SqlDatabase, at: number): void {
  setMetaNumber(db, REPORTED_AT_KEY, at);
}

/**
 * Keeps one org's directory entry up to date. Reports run one after another and read the org when they start, so a
 * slow older report can never bring back a deleted organisation. A failure never affects the member's request.
 */
export function createDirectoryReporter({ source, directory, clock, onError }: DirectoryReporterDeps): DirectoryReporter {
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (work: () => Promise<void>): Promise<void> => {
    queue = queue.then(work).catch(onError);
    return queue;
  };
  return {
    used: (changed) => enqueue(async () => {
      const now = clock.now();
      if (!changed && now.getTime() - source.directoryReportedAt() < REPORT_INTERVAL_MS) return;
      const entry = source.directoryEntry();
      if (entry === null) return;
      await directory.save(entry, now);
      source.setDirectoryReportedAt(now.getTime());
    }),
    async catchUp() {
      let result: CatchUpResult = "failed";
      await enqueue(async () => {
        const entry = source.directoryEntry();
        result = entry === null ? "deleted" : await directory.addMissing(entry) ? "added" : "listed";
      });
      return result;
    },
    // A deleted org is never used again, so nothing later would correct a removal that failed.
    deleted: (orgId) => enqueue(async () => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await directory.remove(orgId);
        } catch (error) {
          if (attempt === REMOVE_ATTEMPTS) throw error;
        }
      }
    })
  };
}
