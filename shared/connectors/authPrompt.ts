import { z } from "zod";
import { mailDraftSchema } from "./mail";
import { connectorIdSchema } from "./contracts";
import { mcpServerLogoSchema } from "@shared/providers/mcp";
import { requestResponseSchema, requestSchema } from "@shared/conversations/contracts";

const promptId = z.string().min(1);
const [approvalRequestSchema, questionRequestSchema] = requestSchema.options;

/**
 * What a connector server asks the user to confirm or fill in (an MCP elicitation), shaped like a thread's own approval or
 * question so the window renders it with the same controls. The raw server schema never reaches the window.
 */
export const connectorConfirmationSchema = z.object({
  request: z.discriminatedUnion("kind", [
    approvalRequestSchema.pick({ kind: true, title: true, details: true, options: true }),
    questionRequestSchema.pick({ kind: true, title: true, questions: true })
  ]),
  /** When the waiting tool call gives up; the card stops accepting answers then. */
  expiresAt: z.string().min(1)
}).strict();

/**
 * A thread-facing prompt while a connector tool call waits on sign-in, approval to send mail, or the user's answer to the server's
 * confirmation. Never carries secrets or tokens.
 */
export const connectorAuthPromptSchema = z.object({
  id: promptId,
  /** The asking thread first, then its parents so a chat can show a bot worker's prompt. */
  conversationIds: z.array(z.string().min(1)).min(1),
  connectorId: connectorIdSchema,
  connectorName: z.string().min(1),
  serverName: z.string().min(1),
  logo: mcpServerLogoSchema.optional(),
  mailDraft: mailDraftSchema.extend({ from: z.email().max(254) }).optional(),
  confirmation: connectorConfirmationSchema.optional(),
  message: z.string().min(1).optional(),
  createdAt: z.string().min(1)
}).strict();

export const connectorAuthPromptListSchema = z.array(connectorAuthPromptSchema);

export const connectorAuthPromptAnswerSchema = z.discriminatedUnion("kind", [
  /** Starts browser sign-in for the connector; the waiting call retries once Nora has tokens. */
  z.object({ kind: z.literal("authorize"), promptId }).strict(),
  z.object({ kind: z.literal("send-email"), promptId }).strict(),
  /** Answers a server's confirmation; Nora sends the server only what the user chose. */
  z.object({ kind: z.literal("confirm"), promptId, response: requestResponseSchema }).strict(),
  z.object({ kind: z.literal("decline"), promptId }).strict(),
  /** Dismisses a server's confirmation without choosing, which servers treat differently from declining. */
  z.object({ kind: z.literal("cancel"), promptId }).strict()
]);

/** The window lists and answers connector prompts here. */
export const connectorAuthPromptsChannel = "connectors:auth-prompts";
/** Pushed with every waiting connector prompt whenever one opens, is answered or lapses. */
export const connectorAuthPromptsChangedChannel = "connectors:auth-prompts-changed";

export const connectorAuthPromptGatewayRequestSchema = z.union([
  z.object({ kind: z.literal("pending") }).strict(),
  connectorAuthPromptAnswerSchema
]);
/** Every reply carries the prompts still waiting, so the window always shows main's truth. */
export const connectorAuthPromptGatewayReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), prompts: connectorAuthPromptListSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);
