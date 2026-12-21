import { z } from "zod";
import { toolPayload } from "@main/connectors/toolPayload";
import type { ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type { MailCandidate, MailSearch } from "@main/types/focus/home.types";
import { outlookUrlSchema } from "@shared/focus/home";
import { excerpt, mailKey } from "./mailText";

const id = z.union([z.string().min(1), z.int()]).transform(String);
const address = z.object({ name: z.string().nullish(), address: z.string().optional(), email: z.string().optional() });
const sender = z.union([z.string(), z.object({ emailAddress: address }), z.array(address), address]).transform((value) => {
  if (typeof value === "string") return value;
  const person = Array.isArray(value) ? value[0] : "emailAddress" in value ? value.emailAddress : value;
  return person?.address || person?.email || person?.name;
});
const text = z.string().nullish();
const message = z.object({
  id: id.optional(), emailId: id.optional(), messageId: id.optional(), uid: id.optional(), conversationId: text, threadId: text,
  subject: text, sender: sender.optional(), from: sender.optional(), receivedDateTime: text, receivedAt: text, date: text,
  isDraft: z.boolean().optional(), folder: text, mailbox: text, webLink: text,
  snippet: text, bodyPreview: text, preview: text, text, textBody: text,
  body: z.union([z.string(), z.object({ contentType: z.string(), content: z.string() })]).nullish()
});
const rows = z.array(z.unknown());
const envelope = z.object({ value: rows.optional(), list: rows.optional(), emails: rows.optional(), messages: rows.optional(), items: rows.optional(), result: rows.optional(), results: rows.optional() });

export function readMailList(connectorId: string, account: string, result: ConnectorToolCallResult, now = Date.now()): MailSearch {
  const payload = toolPayload(result);
  const data = envelope.safeParse(payload).data;
  const list = data ? data.value ?? data.list ?? data.emails ?? data.messages ?? data.items ?? data.result ?? data.results : rows.safeParse(payload).data;
  if (result.isError || !list) return { status: "failed", messages: [] };
  const threads = new Map<string, MailCandidate>();
  let incomplete = false;
  for (const row of list.slice(0, 30)) {
    const item = message.safeParse(row).data;
    if (!item) { incomplete = true; continue; }
    const folder = item.folder ?? item.mailbox;
    if (item.isDraft || (folder && folder.toLowerCase() !== "inbox")) continue;
    const time = Date.parse(item.receivedDateTime || item.receivedAt || item.date || "");
    const from = item.from || item.sender;
    const messageId = item.id || item.emailId || item.messageId || item.uid;
    if (!messageId || !from || !Number.isFinite(time)) { incomplete = true; continue; }
    if (time < now - 14 * 86400000) continue;
    const receivedAt = new Date(time).toISOString();
    const thread = item.conversationId || item.threadId || messageId;
    const previous = threads.get(thread);
    if (previous && previous.receivedAt >= receivedAt) continue;
    const body = typeof item.body === "string" ? item.body : item.body?.contentType.toLowerCase() === "text" ? item.body.content : "";
    const plain = excerpt(item.textBody || item.text || body);
    const detail = plain || excerpt(item.bodyPreview || item.snippet || item.preview || "");
    if (!detail && !item.subject) { incomplete = true; continue; }
    threads.set(thread, {
      key: mailKey(connectorId, messageId), account, sender: from.slice(0, 120), title: (item.subject ?? "").slice(0, 180),
      receivedAt, url: outlookUrlSchema.safeParse(item.webLink).data ?? null,
      read: async () => ({ excerpt: detail, previewOnly: !plain })
    });
  }
  return { status: incomplete ? "incomplete" : "ready", messages: [...threads.values()] };
}
