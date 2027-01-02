import { remoteConnectorsRequestSchema, remoteConnectorsResponseSchema } from "@shared/remote-access/connectors";
import type { RemoteConnectorsRequest } from "@shared/types/remote-access/connectors.types";
import type { RemoteAuditEntry } from "@shared/types/remote-access/remoteAccess.types";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";

/** What to note about a request, naming only IDs: never an email's contents or the address a sign-in ended on. */
function noted(request: RemoteConnectorsRequest): Pick<RemoteAuditEntry, "action" | "targetId"> | null {
  switch (request.kind) {
    case "list":
    case "cancel-sign-in": return null;
    case "answer": return { action: "answer-connector", targetId: request.answer.promptId };
    case "connect": return { action: "connect-service", targetId: request.galleryId };
    case "sign-in":
    case "finish-sign-in": return { action: "connect-service", targetId: request.connectorId };
  }
}

export async function handleConnectorsRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const { connectors } = options;
  if (!connectors) throw new RuntimeFailure("unavailable", "Update Nora on this computer to connect services from other devices.");
  const request = remoteConnectorsRequestSchema.parse(body);
  const run = async () => Response.json(remoteConnectorsResponseSchema.parse(await connectors.handle(request)));
  const action = noted(request);
  return action ? recordRemoteAction(options, identity, { ...action, conversationId: null }, run) : run();
}
