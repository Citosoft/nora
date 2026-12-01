import {
  taskImportReplySchema,
  taskImportSourcesChangedChannel,
  taskImportSourcesChannel
} from "@shared/tasks/importSources";
import type { TaskImportBridge } from "@shared/ipc/types/taskImportGateway.types";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";
import { invokeIpc } from "./invokeIpc";
import { subscribeToIpcEvent } from "./subscribeToIpcEvent";

export function createTaskImportBridge(): TaskImportBridge {
  return {
    async request(input) {
      const reply = taskImportReplySchema.safeParse(await invokeIpc(taskImportSourcesChannel, input));
      if (!reply.success) throw new Error("Nora returned an incompatible response for task imports");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.value;
    },
    onChanged: (listener) => subscribeToIpcEvent<TaskImportSource[]>(taskImportSourcesChangedChannel, listener)
  };
}
