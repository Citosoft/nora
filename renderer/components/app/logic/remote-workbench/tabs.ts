import { getFileEditorLeafName } from "@/components/app/logic/fileEditorPath";
import type { RemoteBench, RemoteToolId } from "@/components/app/types/remoteWorkbench.types";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";

/** What is open in a tool, as title bar tabs. */
export function remoteToolTabs(bench: RemoteBench, tool: RemoteToolId): { tabs: WorkspaceSessionTab[]; activeId: string | null } {
  if (tool === "terminals") {
    return { activeId: bench.activeTerminalId, tabs: (bench.terminals.value ?? []).map(({ id, name, exitCode }) =>
      ({ kind: "terminal", id, name, status: exitCode === null ? "running" : "stopped" })) };
  }
  return { activeId: bench.activeDocumentId, tabs: bench.documents.map(({ kind, id, path }) => ({ kind, id, path, name: getFileEditorLeafName(path), status: "idle" })) };
}
