import { z } from "zod";
import { MAIL_URLS } from "@shared/connectors/mail";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { McpTool } from "@shared/types/provider/mcp.types";

const gmailEndpoint = CONNECTOR_GALLERY.find((entry) => entry.id === "gmail")?.url;
const preferences = z.record(z.string(), z.boolean()).catch({});
export const parseMailSources = (value: unknown) => preferences.parse(value);

const normalize = (name: string) => name.replace(/[-_]/g, "").toLowerCase();
const schema = z.object({
  properties: z.record(z.string(), z.object({ type: z.string().optional() })).default({}),
  required: z.array(z.string()).default([])
});

// Only use known inbox/list operations. A generic list_messages could be a chat tool.
function inboxRequest(tool: McpTool, fastmail: boolean) {
  const name = normalize(tool.name);
  const operation = name.replace(/^(outlook|imap|applemail|microsoft365|office365|mail|email)/, "");
  const inbox = /^listinbox(emails|messages)?$/.test(operation);
  const mail = /^(listemails|listmailmessages|listmailfoldermessages|searchemails)$/.test(name)
    || (operation !== name && /^(listemails|listmessages|listmailfoldermessages|searchemails|searchmessages)$/.test(operation));
  const fastmailSearch = fastmail && /^(fastmail)?(searchemails?|emailsearch|searchmail|queryemails|searchmessages)$/.test(name);
  if (!inbox && !mail && !fastmailSearch && name !== "listmessages") return;
  const parsed = schema.safeParse(tool.inputSchema ?? {});
  if (!parsed.success) return;
  const { properties, required } = parsed.data;
  const field = (...names: string[]) => Object.keys(properties).find((key) => names.includes(normalize(key)));
  const folder = field("folder", "folderid", "mailfolderid", "foldername", "mailbox", "mailboxname");
  const mailDescription = /\b(e-?mails?|mail(box)?|imap|outlook)\b/i.test(tool.description ?? "");
  if (name === "listmessages" && (!folder || !mailDescription)) return;
  if (name === "listinbox" && !mailDescription) return;
  const query = fastmailSearch && field("query", "search", "q");
  if ((name.includes("search") || fastmailSearch) && !folder && !query) return;
  const args: Record<string, string | number> = {};
  if (query && properties[query].type === "string") args[query] = "in:Inbox";
  if (fastmailSearch && !folder && !Object.keys(args).length) return;
  if (folder) args[folder] = normalize(folder).endsWith("id") ? "inbox" : "INBOX";
  const limit = field("limit", "maxresults", "pagesize", "top", "$top", "count");
  if (limit) args[limit] = properties[limit].type === "string" ? "30" : 30;
  if (required.some((key) => !Object.hasOwn(args, key))) return;
  return { kind: "list" as const, tool: tool.name, args };
}

export function mailSource(connector: Connector, choices: Record<string, boolean>) {
  const selected = Object.hasOwn(choices, connector.id) ? choices[connector.id] : undefined;
  if (connector.url === gmailEndpoint) return { kind: "gmail" as const, selected: selected ?? true };
  for (const tool of connector.tools) {
    const request = inboxRequest(tool, connector.url === MAIL_URLS.fastmail);
    if (request) return { ...request, selected: selected ?? false };
  }
}
