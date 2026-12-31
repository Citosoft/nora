import { workspacesRequestSchema, workspacesResponseSchema } from "@shared/remote-access/workspaces";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";

export async function handleWorkspacesRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const request = workspacesRequestSchema.parse(body);
  const { workspaces } = options;
  if (!workspaces) throw new RuntimeFailure("unavailable", "Workspaces cannot be added to this computer from other devices.");
  const run = async () => Response.json(workspacesResponseSchema.parse(await workspaces.handle(request)));
  // Looking around changes nothing here, so only what adds a workspace is noted. Paths and addresses are never stored.
  return request.kind === "add" || request.kind === "clone" ? recordRemoteAction(options, identity, { action: "add-workspace", conversationId: null, targetId: null }, run) : run();
}
