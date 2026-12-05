import type { AgentCapabilities, McpServer } from "@agentclientprotocol/sdk";
import { mcpAuthorization } from "@main/nora-tools/endpoint";
import { mcpStdioBridgeLaunch } from "@main/mcp-stdio-bridge/launch";
import type { RunMcpServer } from "@main/types/nora-tools/noraTools.types";

/**
 * The run's MCP servers (Nora's tools and connectors) for an ACP agent. Every agent must support stdio MCP servers; HTTP is
 * optional. Agents that advertise HTTP reach the loopback endpoints directly, and the others start a stdio bridge to them.
 */
export function acpMcpServers(servers: readonly RunMcpServer[], capabilities: AgentCapabilities | undefined): McpServer[] {
  return capabilities?.mcpCapabilities?.http ? servers.map(acpHttpServer) : servers.map(acpStdioServer);
}

function acpHttpServer(server: RunMcpServer): McpServer {
  return { type: "http", name: server.name, url: server.url, headers: [{ name: "Authorization", value: mcpAuthorization(server) }] };
}

function acpStdioServer(server: RunMcpServer): McpServer {
  const launch = mcpStdioBridgeLaunch(server);
  return { name: server.name, command: launch.command, args: launch.args,
    env: Object.entries(launch.env).map(([name, value]) => ({ name, value })) };
}
