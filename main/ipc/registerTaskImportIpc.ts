import {
  taskImportReplySchema,
  taskImportRequestSchema,
  taskImportSourcesChannel
} from "@shared/tasks/importSources";
import type { TaskImportReplyValue, TaskImportRequest } from "@shared/ipc/types/taskImportGateway.types";
import type { TaskImportIpcDeps } from "@main/types/tasks/importSources.types";

async function apply(deps: TaskImportIpcDeps, request: TaskImportRequest): Promise<TaskImportReplyValue> {
  const { service } = deps;
  switch (request.kind) {
    case "list":
      return { kind: "sources", sources: service.list(request.projectId) };
    case "run":
      return { kind: "sync", result: await service.run(request.id) };
    case "set-enabled": {
      const updated = service.setEnabled(request.id, request.enabled);
      return { kind: "sources", sources: service.list(updated.projectId) };
    }
    case "remove": {
      const removed = service.remove(request.id);
      return { kind: "sources", sources: service.list(removed.projectId) };
    }
  }
}

/** Exposes direct-MCP repeatable task import sources to the Tasks hub. */
export function registerTaskImportIpc(deps: TaskImportIpcDeps): () => void {
  deps.ipc.handle(taskImportSourcesChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) {
      return { ok: false, message: "This window cannot access task import sources" };
    }
    const parsed = taskImportRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: parsed.error.issues[0]?.message ?? "This task import request is not valid" };
    }
    try {
      return taskImportReplySchema.parse({ ok: true, value: await apply(deps, parsed.data) });
    } catch (error: unknown) {
      return {
        ok: false,
        message: error instanceof Error && error.message ? error.message : "The task import request failed"
      };
    }
  });

  return () => {
    deps.ipc.removeHandler(taskImportSourcesChannel);
  };
}
