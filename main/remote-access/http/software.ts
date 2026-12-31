import { softwareRequestSchema, softwareSchema } from "@shared/software-updates/contracts";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";

export async function handleSoftwareRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const request = softwareRequestSchema.parse(body);
  const { software } = options;
  if (!software) throw new RuntimeFailure("unavailable", "This computer cannot be updated from other devices.");
  const run = async () => {
    try { return Response.json(softwareSchema.parse(await software.handle(request))); }
    catch (error) { console.error("[software-updates] remote request failed", error); throw new RuntimeFailure("unavailable", request.kind === "read" ? "This computer could not check for updates." : request.kind === "install-provider" ? "The installation could not be started." : "The update could not be started."); }
  };
  if (request.kind === "read") return run();
  return recordRemoteAction(options, identity, { action: "update-software", conversationId: null, targetId: request.kind === "update-app" ? "nora" : request.kind === "install-provider" ? request.providerId : request.providerIds.join(", ").slice(0, 200) }, run);
}
