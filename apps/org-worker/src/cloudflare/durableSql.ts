import type { SqlDatabase, SqlRow, SqlValue } from "../types/core.types";

/** Durable Object SQLite behind the core's synchronous port. */
export function durableObjectSql(storage: DurableObjectStorage): SqlDatabase {
  return {
    all(sql, ...params) {
      return storage.sql.exec(sql, ...params).toArray().map(toRow);
    },
    run(sql, ...params) {
      storage.sql.exec(sql, ...params);
    },
    transaction(work) {
      return storage.transactionSync(work);
    }
  };
}

function toRow(row: Record<string, SqlStorageValue>): SqlRow {
  const result: Record<string, SqlValue> = {};
  for (const [key, value] of Object.entries(row)) {
    if (value instanceof ArrayBuffer) throw new Error(`Unexpected binary value in ${key}`);
    result[key] = value;
  }
  return result;
}
