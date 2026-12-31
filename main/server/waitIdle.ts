import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import type { WaitIdleOptions } from "@main/types/server/waitIdle.types";
import { activeRunStates } from "@shared/conversations/runActivity";

const countSchema = z.object({ count: z.number().int().nonnegative() });

/**
 * Read from the database rather than asked of the server, because the version being replaced may not know the question.
 * Only meaningful while that server runs: one that was cut off leaves its runs marked as active.
 */
export function countActiveRuns(databasePath: string): number {
  if (!existsSync(databasePath)) return 0;
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const places = activeRunStates.map(() => "?").join(", ");
    return countSchema.parse(database.prepare(`SELECT COUNT(*) AS count FROM conversation_runs WHERE state IN (${places})`).get(...activeRunStates)).count;
  } finally { database.close(); }
}

/** Resolves once no agent is working; reports each time the number still working changes. */
export async function waitIdle({ count, onWaiting, delay, signal }: WaitIdleOptions): Promise<void> {
  let reported = 0;
  for (;;) {
    if (signal.aborted) throw new Error("The update was cancelled. Nothing was changed.");
    const working = count();
    if (working === 0) return;
    if (working !== reported) onWaiting(working);
    reported = working;
    await delay();
  }
}
