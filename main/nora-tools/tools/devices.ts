import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import type { NoraDeviceInfo } from "@main/types/nora-tools/devices.types";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { runTool } from "./result";

export const deviceInput = z.string().trim().min(1).max(100).optional().describe("Another of the user's devices (id or name from list_devices); omit for this one");

function deviceLines({ id, name, environment, problem, workspaces, providers, bots }: NoraDeviceInfo): string {
  const head = `- ${name} (${id ? `id ${id}, ${environment}` : "this device"})`;
  if (problem) return `${head}: unavailable: ${problem}`;
  return `${head}: workspaces ${workspaces.join(", ") || "none"}; providers ${providers.join(", ") || "none"}${bots.length ? `; bots ${bots.join(", ")}` : ""}`;
}

export function registerDeviceTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("list_devices", { ...NORA_TOOLS.list_devices, annotations: { readOnlyHint: true, openWorldHint: false } }, () => runTool(async () => {
    const { devices, note } = await deps.devices.list(context);
    return [...devices.map(deviceLines), ...(note ? ["", note] : [])].join("\n");
  }));
}
