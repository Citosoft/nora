import type {
  NoraTaskImportSourceOperations,
  NoraToolContext,
  SaveNoraTaskImportSourceInput
} from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { shellProjectOf } from "./shellProject";

export function createTaskImportSourceOperations(options: NoraToolOperationOptions): NoraTaskImportSourceOperations {
  const requireTarget = (context: NoraToolContext) => {
    const service = options.taskImportSources;
    if (!service) throw new Error("Automated task import sources are unavailable in this environment.");
    const project = shellProjectOf(options, context);
    if (!project) throw new Error("This thread's workspace has no task board. Task import sources belong to project workspaces.");
    return { service, projectId: project.id, workspaceId: context.conversation.workspace.projectId };
  };

  const requireOwned = (id: string, context: NoraToolContext) => {
    const { service, projectId } = requireTarget(context);
    const existing = service.get(id);
    if (!existing || existing.projectId !== projectId) {
      throw new Error(`No task import source with id "${id}" in this workspace. Call list_task_import_sources for the ids.`);
    }
    return { service, existing };
  };

  return {
    list(context) {
      const { service, projectId } = requireTarget(context);
      return service.list(projectId);
    },
    save(input: SaveNoraTaskImportSourceInput, context) {
      const { service, projectId, workspaceId } = requireTarget(context);
      if (input.id) {
        const existing = service.get(input.id);
        if (!existing || existing.projectId !== projectId) {
          throw new Error(`No task import source with id "${input.id}" in this workspace. Call list_task_import_sources for the ids.`);
        }
      }
      return service.save(
        {
          ...(input.id ? { id: input.id } : {}),
          projectId,
          workspaceId,
          name: input.name,
          connectorId: input.connectorId,
          tool: input.tool,
          args: input.args,
          select: input.select,
          ...(input.column !== undefined ? { column: input.column } : {}),
          ...(input.intervalMinutes !== undefined ? { intervalMinutes: input.intervalMinutes } : {}),
          ...(input.enabled !== undefined ? { enabled: input.enabled } : {})
        },
        { syncNow: input.syncNow ?? true }
      );
    },
    run(id, context) {
      const { service } = requireOwned(id, context);
      return service.run(id);
    },
    remove(id, context) {
      const { service } = requireOwned(id, context);
      return service.remove(id);
    }
  };
}
