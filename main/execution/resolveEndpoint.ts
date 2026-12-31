import type { ConversationEndpoint, LocalHostServices } from "@main/types/execution/endpoint.types";
import type { GatewayDependencies } from "@main/types/execution/gateway.types";
import { ExecutionCommandError } from "./errors";

/** The endpoint that owns an environment; a mismatched one is refused so a thread can never run on the wrong computer. */
export function requireEndpoint(deps: GatewayDependencies, environmentId: string): ConversationEndpoint {
  const endpoint = deps.resolveEndpoint(environmentId);
  if (!endpoint || endpoint.environmentId !== environmentId) throw new ExecutionCommandError("environment", "The owning execution host is unavailable; reconnect to that environment");
  return endpoint;
}

export function requireLocalServices(deps: GatewayDependencies, environmentId: string): LocalHostServices {
  const { local } = requireEndpoint(deps, environmentId);
  if (!local) throw new ExecutionCommandError("unavailable", "This is not available yet for threads on another computer.");
  return local;
}
