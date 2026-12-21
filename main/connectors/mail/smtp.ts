import { isDeepStrictEqual } from "node:util";
import { mailDraftSchema as draft } from "@shared/connectors/mail";
import { z } from "zod";
import { mcpToolInputSchema } from "@shared/providers/mcp";
import type { McpTool } from "@shared/types/provider/mcp.types";
import type { ConnectorStore, MailApproval, StoredConnector } from "@main/types/connectors/connectors.types";
import type { JsonObject } from "@main/jsonValue";
import { ConnectorToolError } from "../toolError";

export const sendTool: McpTool = {
  name: "send_email",
  description: "Request approval to send one plain-text email. Use a single email address and LF line breaks. Never retry an uncertain delivery.",
  inputSchema: mcpToolInputSchema.parse(z.toJSONSchema(draft))
};

export async function sendMail(store: ConnectorStore, connector: StoredConnector, args: JsonObject,
  signal: AbortSignal, approve?: MailApproval) {
  const { auth, id } = connector;
  if (auth.kind !== "imap" || !auth.smtp || !approve) {
    throw new ConnectorToolError("unavailable", "Sending requires an SMTP-enabled account and approval in a chat.");
  }
  const message = draft.safeParse(args);
  if (!message.success || !message.data.body.trim()) {
    throw new ConnectorToolError("tool-failed", "Provide one recipient email address, a subject (up to 160 characters) and plain text (up to 2000 characters).");
  }
  const { host, port, from } = auth.smtp;
  const { to, subject, body } = message.data;
  if (signal.aborted || !(await approve({ from, to, subject, body }, signal))) {
    throw new ConnectorToolError("tool-failed", "Email was not approved. Nothing was sent.");
  }
  const { createTransport } = await import("nodemailer");
  const current = store.get(id);
  if (signal.aborted || !current?.enabled || !isDeepStrictEqual(current.auth, auth) || !isDeepStrictEqual(current.access, connector.access)) {
    throw new ConnectorToolError("unavailable", "Approval expired or the mail connection changed. Nothing was sent.");
  }
  const pass = store.secrets(id).imapPassword;
  if (!pass) throw new ConnectorToolError("unavailable", "Reconnect your mail account before sending.");
  const transport = createTransport({
    host, port, secure: port === 465, requireTLS: true, auth: { user: auth.user, pass },
    disableFileAccess: true, disableUrlAccess: true, connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 20000
  });
  try {
    await transport.sendMail({ from, to, subject, text: body, envelope: { from, to: [to] } });
    return { content: [{ type: "text", text: "The SMTP server accepted the email." }] };
  } catch {
    throw new ConnectorToolError("tool-failed", "Couldn’t confirm delivery. Check the SMTP settings and verify delivery before retrying.");
  } finally {
    transport.close();
  }
}
