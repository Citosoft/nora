import { z } from "zod";
import { galleryEntryForUrl } from "@shared/connectors/gallery";
import type { ConnectorProbe, ConnectorStore, MailApproval, StoredConnector } from "@main/types/connectors/connectors.types";
import type { McpTool } from "@shared/types/provider/mcp.types";
import type { JsonObject } from "@main/jsonValue";
import { ConnectorToolError } from "../toolError";
import { appleMail } from "./apple";
import { sendMail, sendTool } from "./smtp";
import { imapMail } from "./imap";
import { microsoftMail } from "./microsoft";

const limit = z.int().min(1).max(30).default(10);
const parameters = z.object({ limit }).strict();
const name = "list_inbox_emails";
const inboxTools: McpTool[] = [{ name, description: "Read recent inbox messages with short previews. Does not mark them as read.",
  inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 30, default: 10 } }, additionalProperties: false } }];

export function mailTools({ auth }: StoredConnector) {
  return auth.kind === "imap" && auth.smtp ? [...inboxTools, sendTool] : inboxTools;
}

export function isLocalMail({ auth }: StoredConnector) {
  return auth.kind !== "header" && auth.kind !== "oauth";
}

async function read(store: ConnectorStore, { auth, id }: StoredConnector, signal: AbortSignal, count: number) {
  switch (auth.kind) {
    case "microsoft": return microsoftMail(store, id, auth.account, signal, count);
    case "apple": return appleMail(signal, count);
    case "imap": return imapMail(auth, store.secrets(id).imapPassword, signal, count);
    default: throw new ConnectorToolError("unavailable", "Unknown mail connection.");
  }
}

export async function checkMail(store: ConnectorStore, connector: StoredConnector, verify: boolean): Promise<ConnectorProbe> {
  const logo = galleryEntryForUrl(connector.url)?.logo;
  if (connector.auth.kind === "microsoft" && !store.secrets(connector.id).microsoftCache) {
    return { status: "needs-auth", logo, tools: inboxTools, message: "Sign in to Microsoft to read your inbox." };
  }
  try {
    // Only explicit setup and refresh may prompt for Automation or connect to IMAP.
    if (verify && connector.auth.kind !== "microsoft") await read(store, connector, AbortSignal.timeout(30000), 0);
    return { status: "connected", logo, tools: mailTools(connector) };
  } catch (error) {
    return { status: "failed", tools: [], logo, message: error instanceof ConnectorToolError ? error.message : "Couldn’t check the mail connection." };
  }
}

export async function callMail(store: ConnectorStore, connector: StoredConnector, tool: string, args: JsonObject, signal: AbortSignal, approve?: MailApproval) {
  if (!store.get(connector.id)?.enabled) throw new ConnectorToolError("unavailable", "This connection is unavailable.");
  if (tool === sendTool.name && connector.auth.kind === "imap" && connector.auth.smtp) {
    return sendMail(store, connector, args, signal, approve);
  }
  const parsed = parameters.safeParse(args);
  if (tool !== name || !parsed.success) throw new ConnectorToolError("tool-failed", "Use list_inbox_emails with a limit of 1 to 30.");
  const messages = await read(store, connector, signal, parsed.data.limit);
  return { content: [{ type: "text", text: JSON.stringify({ messages }) }] };
}
