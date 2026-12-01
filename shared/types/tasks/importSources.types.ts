import type { z } from "zod";
import type {
  taskImportSourceSchema,
  taskImportSyncResultSchema,
  taskImportSyncStatusSchema
} from "@shared/tasks/importSources";

export type TaskImportSyncStatus = z.infer<typeof taskImportSyncStatusSchema>;
export type TaskImportSource = z.infer<typeof taskImportSourceSchema>;
export type TaskImportSyncResult = z.infer<typeof taskImportSyncResultSchema>;
