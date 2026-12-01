import type { z } from "zod";
import type { taskImportReplyValueSchema, taskImportRequestSchema } from "@shared/tasks/importSources";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";

export type TaskImportRequest = z.infer<typeof taskImportRequestSchema>;
export type TaskImportReplyValue = z.infer<typeof taskImportReplyValueSchema>;

export interface TaskImportBridge {
  request(input: TaskImportRequest): Promise<TaskImportReplyValue>;
  onChanged(listener: (sources: TaskImportSource[]) => void): () => void;
}
