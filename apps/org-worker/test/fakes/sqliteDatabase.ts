/// <reference types="node" />
import { DatabaseSync } from "node:sqlite";
import type { SqlDatabase, SqlRow, SqlValue } from "../../src/types/core.types";

/** Real SQLite (Node's built-in) behind the core's port, so tests run the same SQL the Durable Object does. */
export function createSqliteDatabase(): SqlDatabase {
  const db = new DatabaseSync(":memory:");
  let depth = 0;
  return {
    all(sql: string, ...params: SqlValue[]): SqlRow[] {
      return db.prepare(sql).all(...params).map((row) => toRow(row));
    },
    run(sql: string, ...params: SqlValue[]): void {
      db.prepare(sql).run(...params);
    },
    transaction<T>(work: () => T): T {
      const name = `sp${depth}`;
      depth += 1;
      db.exec(`SAVEPOINT ${name}`);
      try {
        const value = work();
        db.exec(`RELEASE ${name}`);
        return value;
      } catch (error) {
        db.exec(`ROLLBACK TO ${name}`);
        db.exec(`RELEASE ${name}`);
        throw error;
      } finally {
        depth -= 1;
      }
    }
  };
}

function toRow(row: Record<string, unknown>): SqlRow {
  const result: Record<string, SqlValue> = {};
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === "bigint") result[key] = Number(value);
    else if (typeof value === "string" || typeof value === "number" || value === null) result[key] = value;
    else throw new Error(`Unsupported SQLite value in ${key}`);
  }
  return result;
}
