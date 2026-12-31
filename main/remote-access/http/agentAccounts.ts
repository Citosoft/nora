import { agentAccountsRequestSchema, agentAccountsResponseSchema } from "@shared/remote-access/agentAccounts";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";

export async function handleAgentAccountsRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const request = agentAccountsRequestSchema.parse(body);
  const { agentAccounts } = options;
  if (!agentAccounts) throw new RuntimeFailure("unavailable", "Agents cannot be signed in to on this computer from other devices.");
  const run = async () => Response.json(agentAccountsResponseSchema.parse(await agentAccounts.handle(request)));
  return request.kind === "start" ? recordRemoteAction(options, identity, { action: "sign-in-agent", conversationId: null, targetId: request.providerKind }, run) : run();
}
