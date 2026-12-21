import { text } from "node:stream/consumers";
import type { MessageStructureObject } from "imapflow";
import type { MailAuth } from "@main/types/connectors/connectors.types";
import { ConnectorToolError } from "../toolError";

function textParts(node: MessageStructureObject): MessageStructureObject[] {
  if (node.disposition === "attachment" || node.type === "message/rfc822") return [];
  if (node.type === "text/plain" || node.type === "text/html") return [node];
  return node.childNodes?.flatMap(textParts) ?? [];
}

export async function imapMail(auth: Extract<MailAuth, { kind: "imap" }>, password: string | undefined, signal: AbortSignal, limit: number) {
  if (!password) throw new ConnectorToolError("unavailable", "Remove this connection and add it again with an app password.");
  const { ImapFlow } = await import("imapflow");
  const client = new ImapFlow({ host: auth.host, port: auth.port, secure: true, auth: { user: auth.user, pass: password },
    logger: false, connectionTimeout: 12000, socketTimeout: 20000, disableAutoIdle: true });
  const close = () => client.close();
  client.on("error", close);
  signal.throwIfAborted();
  signal.addEventListener("abort", close, { once: true });
  try {
    await client.connect();
    const inbox = await client.mailboxOpen("INBOX", { readOnly: true });
    if (!limit || !inbox.exists) return [];
    const start = Math.max(1, inbox.exists - limit + 1);
    const recent = await client.fetchAll(`${start}:${inbox.exists}`, { envelope: true, internalDate: true, bodyStructure: true, flags: true, uid: true });
    const messages = [];
    for (const row of recent.reverse()) {
      const from = row.envelope?.from?.[0];
      if (!from || row.flags?.has("\\Deleted") || row.flags?.has("\\Draft")) continue;
      const parts = row.bodyStructure ? textParts(row.bodyStructure) : [];
      const part = parts.find((item) => item.type === "text/plain") ?? parts[0];
      let preview = "";
      if (part) {
        const { content } = await client.download(String(row.uid), part.part || "1", { uid: true, maxBytes: 4096, chunkSize: 4096 });
        if (content) {
          // ImapFlow has already decoded transfer encoding and charset for this bounded part.
          const { simpleParser } = await import("mailparser");
          const mime = `Content-Type: ${part.type}; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${await text(content)}`;
          const parsed = await simpleParser(mime, { skipTextToHtml: true, skipTextLinks: true });
          preview = parsed.text?.trim() ?? "";
        }
      }
      const date = row.internalDate ?? row.envelope?.date;
      messages.push({ id: `${inbox.uidValidity}-${row.uid}`, subject: row.envelope?.subject ?? "", from: from.address || from.name || "",
        date: date instanceof Date ? date.toISOString() : date, preview: preview.slice(0, 1000) });
    }
    return messages;
  } catch {
    throw new ConnectorToolError("tool-failed", "Couldn’t read the IMAP inbox. Check the TLS server, username and app password.");
  } finally {
    signal.removeEventListener("abort", close);
    close();
  }
}
