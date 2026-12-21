import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual, promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { z } from "zod";
import type { ConnectorStore, MailAuth } from "@main/types/connectors/connectors.types";
import { ConnectorToolError } from "../toolError";

const tool = "list-mail-folder-messages";
const files = [".token-cache.json", ".cache-key", ".selected-account.json"];
const execute = promisify(execFile);
const response = z.object({ value: z.array(z.object({
  id: z.string(), subject: z.string().nullish(), from: z.object({ emailAddress: z.object({ address: z.string() }) }),
  receivedDateTime: z.string(), bodyPreview: z.string().nullish(), webLink: z.string().nullish(),
  conversationId: z.string().nullish(), isDraft: z.boolean().optional()
})) });

// Run the pinned CLI in a private working directory. Never load a user's unrelated
// Softeria profile or inherit Graph endpoint overrides from the launching shell.
export async function microsoftMail(store: ConnectorStore, id: string, account: Extract<MailAuth, { kind: "microsoft" }>["account"],
  signal: AbortSignal, limit?: number) {
  const cache = store.secrets(id).microsoftCache;
  if (limit && !cache) throw new ConnectorToolError("needs-auth", "Sign in to Microsoft in Settings.");
  const cwd = await mkdtemp(join(tmpdir(), "nora-outlook-"));
  const env = { ...getDefaultEnvironment(), HOME: cwd, USERPROFILE: cwd, APPDATA: cwd, XDG_CONFIG_HOME: cwd,
    ELECTRON_RUN_AS_NODE: "1", MS365_MCP_TENANT_ID: account === "personal" ? "consumers" : "organizations",
    MS365_MCP_TOKEN_CACHE_PATH: join(cwd, files[0]), MS365_MCP_SELECTED_ACCOUNT_PATH: join(cwd, files[2]), MS365_MCP_USE_KEYTAR: "0" };
  const args = [require.resolve("@softeria/ms-365-mcp-server"), "--read-only", "--enabled-tools", `^${tool}$`, "--allowed-scopes", "Mail.Read"];
  try {
    if (cache && limit) {
      for (const file of files) if (cache[file]) await writeFile(join(cwd, file), cache[file], { mode: 0o600 });
    }
    const messages = limit ? await listMessages(cwd, env, args, signal, limit) : [];
    if (!limit) await execute(process.execPath, [...args, "--login", "--auth-browser"], { cwd, env, signal, windowsHide: true });
    signal.throwIfAborted();
    const next: Record<string, string> = {};
    for (const file of files) {
      const content = await readFile(join(cwd, file), "utf8").catch(() => null);
      if (content) next[file] = content;
    }
    if (!next[files[0]] || !next[files[1]]) throw new Error("Missing Microsoft session");
    // Signing out or removing the connector while a request runs must win.
    signal.throwIfAborted();
    if (!store.get(id)?.enabled || (limit && !isDeepStrictEqual(cache, store.secrets(id).microsoftCache))) {
      throw new ConnectorToolError("unavailable", "The Outlook connection changed. Retry with the current account.");
    }
    if (!isDeepStrictEqual(cache, next)) store.updateSecrets(id, { microsoftCache: next });
    return messages;
  } catch (error) {
    if (error instanceof ConnectorToolError) throw error;
    throw new ConnectorToolError("tool-failed", limit ? "Couldn’t read Outlook. Check the connection and try again." : "Microsoft sign-in did not complete. Check account type and consent.");
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function listMessages(cwd: string, env: Record<string, string>, args: string[], signal: AbortSignal, limit: number) {
  const client = new Client({ name: "nora-mail", version: "1.0.0" });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, cwd, env, args, stderr: "ignore" }), { signal });
    const result = await client.callTool({ name: tool, arguments: { mailFolderId: "inbox", top: limit,
      orderby: "receivedDateTime desc", select: "id,subject,from,receivedDateTime,bodyPreview,webLink,conversationId,isDraft" } }, undefined, { signal });
    if (result.isError) throw new ConnectorToolError("needs-auth", "Check your Microsoft sign-in and Mail.Read permission.");
    const part = z.array(z.object({ type: z.string(), text: z.string().optional() })).safeParse(result.content).data?.find((entry) => entry.type === "text");
    const payload: unknown = result.structuredContent ?? JSON.parse(part?.text ?? "null");
    return response.parse(payload).value.slice(0, limit);
  } finally { await client.close(); }
}
