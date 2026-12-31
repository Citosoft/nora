import { z } from "zod";
import { providerKindSchema } from "@shared/providers/providerKinds";
import { providerAccountSchema, providerLoginMethodSchema } from "@shared/providers/account";

/**
 * `POST /v1/agents/accounts`: reads who a computer's agents are signed in as, and signs them in there from another device.
 * Sent only to runtimes that list `agents.sign-in`. The computer does the signing in and keeps the credentials; a client sees
 * only the page to open. Finishing takes as long as the person does, so a sign-in is asked about by ID.
 */
const agent = { providerKind: providerKindSchema, instanceId: z.string().min(1).max(512) };
const signInId = z.uuid();

export const agentAccountsRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("read"), ...agent }).strict(),
  /** Replaces any sign-in already under way for the agent. `methodId` picks one of its `loginMethods`. */
  z.object({ kind: z.literal("start"), ...agent, methodId: z.string().min(1).max(64).optional() }).strict(),
  z.object({ kind: z.literal("status"), signInId }).strict(),
  /** The code the page showed, for a sign-in that `acceptsCode`. */
  z.object({ kind: z.literal("code"), signInId, code: z.string().trim().min(1).max(4096).regex(/^[\x21-\x7e]+$/) }).strict(),
  z.object({ kind: z.literal("cancel"), signInId }).strict()
]);

export const signInPromptSchema = z.object({
  url: z.url({ protocol: /^https$/ }),
  /** To type into the page. */
  userCode: z.string().min(1).max(64).nullable(),
  /** The page ends by showing a code to bring back. */
  acceptsCode: z.boolean()
}).strict();
export const signInStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("starting") }).strict(),
  z.object({ status: z.literal("waiting"), prompt: signInPromptSchema }).strict(),
  z.object({ status: z.literal("checking") }).strict(),
  z.object({ status: z.literal("done") }).strict(),
  z.object({ status: z.literal("failed"), message: z.string().min(1) }).strict()
]);

export const agentAccountsResponseSchema = z.discriminatedUnion("kind", [
  /** `canSignIn` is false for agents that can only be signed in on the computer itself. */
  z.object({ kind: z.literal("account"), account: providerAccountSchema, loginMethods: z.array(providerLoginMethodSchema).max(8), canSignIn: z.boolean() }).strict(),
  z.object({ kind: z.literal("sign-in"), signInId, state: signInStateSchema }).strict()
]);
