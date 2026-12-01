import { deriveTaskTitle } from "@shared/taskDraft";
import type { ImportedTaskItem } from "@main/types/tasks/importSources.types";
import type { TaskDocument, TaskDocumentPatch, TaskSource } from "@shared/types/tasks/taskSource.types";

/**
 * The changes that bring an imported task's file in line with its item, or null when it already matches. The
 * source wins for the fields it maps: title, link, and the due date when the select returns one (null clears it).
 * A task created by hand for the same item is adopted by the import source so later syncs match it by connector.
 */
export function importedTaskPatch(document: TaskDocument, item: ImportedTaskItem, source: TaskSource): TaskDocumentPatch | null {
  const patch: TaskDocumentPatch = {};
  if (deriveTaskTitle(document.body, "") !== item.title) patch.title = item.title;
  if (item.dueDate !== undefined && item.dueDate !== document.dueDate) patch.dueDate = item.dueDate;
  const current = document.source;
  const next: TaskSource = {
    system: current?.system ?? source.system,
    externalId: item.id,
    url: item.url ?? current?.url ?? null,
    connectorId: source.connectorId,
    importSourceId: current?.importSourceId ?? source.importSourceId
  };
  if (!current || current.url !== next.url || current.connectorId !== next.connectorId || current.importSourceId !== next.importSourceId) {
    patch.source = next;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}
