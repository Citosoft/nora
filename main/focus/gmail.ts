import { excerpt, mailKey } from "./mailText";
import { z } from "zod";
import { toolPayload } from "@main/connectors/toolPayload";
import { ConnectorToolError } from "@main/connectors/toolError";
import type { MailCandidate, MailSearch, MailTool } from "@main/types/focus/home.types";
import { gmailUrlSchema } from "@shared/focus/home";

const message = z.object({
  id: z.string().min(1), subject: z.string().default(""), snippet: z.string().default(""),
  sender: z.string(), date: z.iso.datetime({ offset: true }), labelIds: z.array(z.string()), viewUrl: z.string().optional()
});
const threadSchema = z.object({ viewUrl: z.string().optional(), messages: z.array(message) });
const searchReply = z.object({ threads: z.array(threadSchema.catch({ messages: [] })) });
const bodyReply = z.object({ id: z.string(), plaintextBody: z.string() });

async function readMessage(call: MailTool, messageId: string, snippet: string) {
  try {
    const result = await call("get_message", { messageId, messageFormat: "PLAIN_TEXT" });
    const parsed = bodyReply.safeParse(toolPayload(result));
    if (!result.isError && parsed.success && parsed.data.id === messageId) {
      const body = excerpt(parsed.data.plaintextBody);
      if (body) return { excerpt: body, previewOnly: false };
    }
  } catch (error) {
    if (error instanceof ConnectorToolError && error.kind === "needs-auth") throw error;
  }
  return { excerpt: excerpt(snippet), previewOnly: true };
}

export async function searchGmail(connectorId: string, call: MailTool, account = "Gmail"): Promise<MailSearch> {
  const search = await call("search_threads", {
    query: "in:inbox newer_than:14d -category:promotions -category:social -from:me", pageSize: 30, view: "THREAD_VIEW_SUMMARY"
  });
  const payload = toolPayload(search);
  if (!search.isError && z.object({}).strict().safeParse(payload).success) return { status: "ready", messages: [] };
  const reply = searchReply.safeParse(payload);
  if (search.isError || !reply.success) return { status: "failed", messages: [] };
  const messages = new Map<string, MailCandidate>();
  let incomplete = false;
  for (const thread of reply.data.threads) {
    const latest = thread.messages.at(-1);
    if (!latest) { incomplete = true; continue; }
    if (!latest.labelIds.includes("INBOX") || latest.labelIds.some((label) =>
      ["SENT", "DRAFT", "SPAM", "TRASH", "CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL"].includes(label))) continue;
    const url = gmailUrlSchema.safeParse(thread.viewUrl ?? latest.viewUrl);
    if (!url.success) { incomplete = true; continue; }
    const key = mailKey(connectorId, latest.id);
    messages.set(key, {
      key, account, title: latest.subject.slice(0, 180), sender: latest.sender.slice(0, 120),
      receivedAt: new Date(latest.date).toISOString(), url: url.data,
      read: () => readMessage(call, latest.id, latest.snippet)
    });
  }
  return { status: incomplete ? "incomplete" : "ready", messages: [...messages.values()] };
}
