import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { workbenchRequestSchema, workbenchResponseSchema } from "@shared/remote-access/workbench";
import type { WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";

async function answer({ files, terminals }: RuntimeApiOptions, request: WorkbenchRequest): Promise<WorkbenchResponse> {
  switch (request.kind) {
    case "terminals": case "open-terminal": case "close-terminal":
      if (!terminals) throw new RuntimeFailure("unavailable", "Terminals on this computer cannot be used from other devices.");
      return terminals.handle(request);
    default:
      if (!files) throw new RuntimeFailure("unavailable", "Files on this computer cannot be used from other devices.");
      return files.handle(request);
  }
}

export async function handleWorkbenchRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const request = workbenchRequestSchema.parse(body);
  const run = async () => Response.json(workbenchResponseSchema.parse(await answer(options, request)));
  switch (request.kind) {
    // Looking around changes nothing here, so it is not noted.
    case "files": case "search-files": case "read-file": case "changes": case "diff": case "commit-files": case "terminals": return run();
    case "open-terminal": case "close-terminal": return recordRemoteAction(options, identity, { action: "use-terminal", conversationId: null, targetId: null }, run);
    default: return recordRemoteAction(options, identity, { action: "change-files", conversationId: null, targetId: null }, run);
  }
}
