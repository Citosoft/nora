import { getCACertificates } from "node:tls";
import { Agent } from "undici";
import type { ConnectorNetwork, ConnectorNetworkRequestInit } from "@main/types/connectors/connectors.types";

/**
 * Use the machine's trusted enterprise CAs alongside Node's defaults, scoped to MCP traffic. Reading the system
 * certificate store is synchronous and costs 60-130ms, so the agent is built on the first request, not at startup.
 */
export function createConnectorNetwork(): ConnectorNetwork {
  let dispatcher: Agent | null = null;
  const getDispatcher = (): Agent => dispatcher ??= new Agent({ connect: { ca: [...new Set([...getCACertificates("default"), ...getCACertificates("system")])] } });
  return {
    fetch: (input, init) => {
      const options: ConnectorNetworkRequestInit = { ...init, dispatcher: getDispatcher() };
      return fetch(input, options);
    },
    close: () => dispatcher?.destroy() ?? Promise.resolve()
  };
}
