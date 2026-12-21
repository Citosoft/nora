import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import { connectorIdSchema, connectorUrlSchema } from "@shared/connectors/contracts";
import type { NoraConnectorInfo, NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { formatConnectorList } from "../operations/connectors";
import { runTool } from "./result";

const idField = connectorIdSchema.describe("Connector id from list_connectors");
const describeConnector = ({ name, status, enabled, toolCount, message }: NoraConnectorInfo): string =>
  `${name} is ${status}${enabled ? "" : " and turned off"} with ${toolCount} tools${message ? `: ${message}` : ""}.`;

/**
 * Runtimes ask the user before a non-read-only tool marked open-world or destructive runs (Codex through an MCP elicitation). Adding,
 * signing in to and toggling connectors are what the user just asked for, so they are annotated like Nora's other management tools and
 * run without a second confirmation; removal stays destructive and asks first.
 */
export function registerConnectorTools(server: McpServer, context: NoraToolContext, deps: Pick<NoraToolDeps, "connectors">, requestSignal: AbortSignal): void {
  const { connectors } = deps;
  server.registerTool("list_connectors", { ...NORA_TOOLS.list_connectors, inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, () => runTool(() => formatConnectorList(connectors.list())));

  server.registerTool("add_connector", { ...NORA_TOOLS.add_connector,
    inputSchema: {
      gallery_id: z.string().trim().min(1).max(64).optional().describe("Gallery service id from list_connectors"),
      name: z.string().trim().min(1).max(80).optional().describe("Display name, with url, for a server that is not in the gallery"),
      url: connectorUrlSchema.optional().describe("The server's https MCP URL, with name")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(async () => {
    const target = input.gallery_id ? { galleryId: input.gallery_id } : input.name && input.url ? { name: input.name, url: input.url } : null;
    if (!target) throw new Error("Pass gallery_id, or both name and url.");
    const added = await connectors.add(target);
    return `Added ${added.name} (id ${added.id}). It is not signed in yet: call sign_in_connector next.`;
  }));

  server.registerTool("sign_in_connector", { ...NORA_TOOLS.sign_in_connector, inputSchema: { id: idField },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, ({ id }, extra) => runTool(async () => describeConnector(await connectors.signIn(id, context, AbortSignal.any([requestSignal, extra.signal])))));

  server.registerTool("update_connector", { ...NORA_TOOLS.update_connector,
    inputSchema: { id: idField, enabled: z.boolean().optional().describe("true turns it on, false turns it off; omit to re-check the connection") },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, ({ id, enabled }) => runTool(async () => describeConnector(await connectors.update(id, enabled))));

  server.registerTool("remove_connector", { ...NORA_TOOLS.remove_connector, inputSchema: { id: idField },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }
  }, ({ id }) => runTool(async () => `Removed ${await connectors.remove(id)}.`));
}
