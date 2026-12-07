import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { runTool } from "./result";

const frontmatterValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string())
]);

/**
 * Registers Nora's built-in Obsidian MCP tools when Obsidian is enabled and at least one vault
 * is connected. Write tools are omitted for read-only workspaces/workers.
 */
export function registerObsidianTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  if (!deps.obsidian.isEnabled()) return;
  const obsidian = deps.obsidian;

  server.registerTool("obsidian_list_vaults", {
    ...NORA_TOOLS.obsidian_list_vaults,
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, () => runTool(() => JSON.stringify(obsidian.listVaults(context), null, 2)));

  server.registerTool("obsidian_list_notes", {
    ...NORA_TOOLS.obsidian_list_notes,
    inputSchema: {
      vault_id: z.string().optional().describe("Optional vault id or name; defaults to the workspace's linked vault or default vault"),
      folder: z.string().optional().describe("Optional vault-relative folder; defaults to the workspace's linked subfolder. Pass \"\" to list the full vault"),
      tag: z.string().optional().describe("Optional tag filter (with or without leading #)"),
      limit: z.number().int().min(1).max(300).optional().describe("Maximum notes to return (default 100)")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(async () => JSON.stringify(await obsidian.listNotes({
    ...(input.vault_id !== undefined ? { vaultId: input.vault_id } : {}),
    ...(input.folder !== undefined ? { folder: input.folder } : {}),
    ...(input.tag !== undefined ? { tag: input.tag } : {}),
    ...(input.limit !== undefined ? { limit: input.limit } : {})
  }, context), null, 2)));

  server.registerTool("obsidian_search", {
    ...NORA_TOOLS.obsidian_search,
    inputSchema: {
      query: z.string().min(1).describe("Text or #tag to search for across note titles, tags, frontmatter, and content"),
      vault_id: z.string().optional().describe("Optional vault id or name; defaults to the workspace's linked vault"),
      folder: z.string().optional().describe("Optional vault-relative folder; defaults to the workspace's linked subfolder. Pass \"\" to search the full vault"),
      limit: z.number().int().min(1).max(100).optional().describe("Maximum matches to return (default 30)")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(async () => JSON.stringify(await obsidian.searchNotes({
    query: input.query,
    ...(input.vault_id !== undefined ? { vaultId: input.vault_id } : {}),
    ...(input.folder !== undefined ? { folder: input.folder } : {}),
    ...(input.limit !== undefined ? { limit: input.limit } : {})
  }, context), null, 2)));

  server.registerTool("obsidian_read_note", {
    ...NORA_TOOLS.obsidian_read_note,
    inputSchema: {
      path: z.string().min(1).describe("Vault-relative note path (e.g. \"Projects/nora-oss/Progress.md\"; .md is optional)"),
      vault_id: z.string().optional().describe("Optional vault id or name; defaults to the workspace's linked vault")
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }, (input) => runTool(async () => JSON.stringify(await obsidian.readNote({
    path: input.path,
    ...(input.vault_id !== undefined ? { vaultId: input.vault_id } : {})
  }, context), null, 2)));

  if (context.conversation.workspace.access === "read") return;

  server.registerTool("obsidian_write_note", {
    ...NORA_TOOLS.obsidian_write_note,
    inputSchema: {
      path: z.string().min(1).describe("Vault-relative note path (e.g. \"Projects/nora-oss/Progress.md\"; .md is added automatically)"),
      content: z.string().describe("Full Markdown content to write"),
      vault_id: z.string().optional().describe("Optional vault id or name; defaults to the workspace's linked vault"),
      frontmatter: z.record(z.string(), frontmatterValueSchema).optional().describe("Optional YAML frontmatter key/value pairs to merge into the note"),
      overwrite: z.boolean().optional().describe("Set false to fail if the note already exists (default true)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, (input) => runTool(async () => JSON.stringify(await obsidian.writeNote({
    path: input.path,
    content: input.content,
    ...(input.vault_id !== undefined ? { vaultId: input.vault_id } : {}),
    ...(input.frontmatter !== undefined ? { frontmatter: input.frontmatter } : {}),
    ...(input.overwrite !== undefined ? { overwrite: input.overwrite } : {})
  }, context), null, 2)));

  server.registerTool("obsidian_append_note", {
    ...NORA_TOOLS.obsidian_append_note,
    inputSchema: {
      path: z.string().min(1).describe("Vault-relative note path (e.g. \"Projects/nora-oss/Progress.md\")"),
      content: z.string().min(1).describe("Markdown snippet to append"),
      vault_id: z.string().optional().describe("Optional vault id or name; defaults to the workspace's linked vault"),
      heading: z.string().optional().describe("Optional Markdown heading (e.g. \"Progress\" or \"## Decisions\") to append under; created if missing"),
      create_if_missing: z.boolean().optional().describe("Create the note if it does not exist yet (default true)")
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(async () => JSON.stringify(await obsidian.appendNote({
    path: input.path,
    content: input.content,
    ...(input.vault_id !== undefined ? { vaultId: input.vault_id } : {}),
    ...(input.heading !== undefined ? { heading: input.heading } : {}),
    ...(input.create_if_missing !== undefined ? { createIfMissing: input.create_if_missing } : {})
  }, context), null, 2)));
}
