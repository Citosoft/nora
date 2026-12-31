import { z } from "zod";
import { installationIdSchema } from "@shared/remote-access/directory";
import { inboxCommandSchema, inboxItemSchema } from "./contracts";

/** Window ↔ main contract for the inboxes of the account's other computers, shown together with this one's. */
export const computerInboxesChannel = "inbox:computers";
/** Main → window: pushed with every other computer's inbox whenever one changes. */
export const computerInboxesChangedChannel = "inbox:computers-changed";

/** A computer's inbox as last read, with its threads under its own ID. Kept while the computer is offline. */
export const computerInboxSchema = z.object({ runtimeId: installationIdSchema, items: z.array(inboxItemSchema) }).strict();
/** Computers whose inbox has not been read yet are left out. */
export const computerInboxesSchema = z.array(computerInboxSchema).max(32);

export const computerInboxesRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("list") }).strict(),
  z.object({ kind: z.literal("command"), runtimeId: installationIdSchema, command: inboxCommandSchema }).strict()
]);
export const computerInboxesReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), inboxes: computerInboxesSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);
