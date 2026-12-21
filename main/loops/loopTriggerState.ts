import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createJsonFileStore } from "@main/helpers/jsonFileStore";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { LoopTriggerState } from "@main/types/loopTriggers.types";

const MAX_ENTRIES = 500;
const text = (max: number) => z.string().max(max);

const stateSchema = z.object({
  version: z.literal(1),
  entries: z.array(z.object({
    projectId: text(300),
    definitionId: text(200),
    triggerKey: text(8_000),
    nextRunAt: z.string().datetime().nullable(),
    poll: z.object({ seen: z.record(z.string(), z.string()), lastPolledAt: z.string() }).nullable(),
    lastFired: z.object({
      at: z.string().datetime(),
      outcome: z.enum(["started", "skipped", "failed"]),
      message: text(500)
    }).nullable()
  })).transform((entries) => entries.slice(0, MAX_ENTRIES))
});

/** Trigger runtime state in `workflow-triggers.json` under the state directory. */
export function createLoopTriggerStateStore(directory: string, onReadError: (error: unknown) => void): JsonFileStore<LoopTriggerState> {
  return createJsonFileStore<LoopTriggerState>({
    path: path.join(directory, "workflow-triggers.json"),
    nextId: randomUUID,
    empty: { version: 1, entries: [] },
    normalize: (value) => stateSchema.parse(value),
    onReadError
  });
}
