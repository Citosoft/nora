import type { TaskImportBridge } from "@shared/ipc/types/taskImportGateway.types";

export const taskImportClient: TaskImportBridge = {
  request: (input) => window.nora.taskImports.request(input),
  onChanged: (listener) => window.nora.taskImports.onChanged(listener)
};
