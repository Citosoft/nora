import { describe, expect, it } from "vitest";
import { orgDataTables } from "../src/core/schema";
import { ADA, BOB, createCoreHarness, ORG_ID, orgWith } from "./fakes/coreHarness";
import { createSqliteDatabase } from "./fakes/sqliteDatabase";
import type { SqlDatabase } from "../src/types/core.types";

const rows = (db: SqlDatabase, table: string): number => db.all(`SELECT * FROM "${table}"`).length;

/** Fills a table whatever its columns are, so tables added later are covered without touching this test. */
function fill(db: SqlDatabase, table: string): void {
  const columns = db.all(`SELECT name, type FROM pragma_table_info('${table}')`);
  db.run(`PRAGMA ignore_check_constraints = ON`);
  db.run(`INSERT INTO "${table}" (${columns.map((column) => `"${String(column["name"])}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    ...columns.map((column) => column["type"] === "INTEGER" ? 1 : "left behind"));
}

describe("deleting an organisation", () => {
  it("erases every table", () => {
    const db = createSqliteDatabase();
    const h = createCoreHarness(db);
    orgWith(h, [[BOB, "member"]]);
    h.core.setDirectoryReportedAt(1);
    const tables = orgDataTables(db);
    expect(tables).toEqual(expect.arrayContaining(["org", "members", "org_policy", "shared_threads", "shared_thread_participants", "shared_thread_messages"]));
    for (const table of tables) if (rows(db, table) === 0) fill(db, table);
    expect(tables.filter((table) => rows(db, table) === 0)).toEqual([]);

    expect(h.ok(ADA, { kind: "delete" })).toEqual({ deleted: true, orgId: ORG_ID });

    expect(tables.filter((table) => rows(db, table) > 0)).toEqual([]);
    expect(db.all("SELECT key FROM schema_meta")).toEqual([{ key: "version" }]);
  });

  it("erases nothing when the caller may not delete it", () => {
    const db = createSqliteDatabase();
    const h = createCoreHarness(db);
    orgWith(h, [[BOB, "admin"]]);
    expect(h.call(BOB, { kind: "delete" })).toMatchObject({ ok: false, code: "forbidden" });
    expect(rows(db, "members")).toBe(2);
  });
});
