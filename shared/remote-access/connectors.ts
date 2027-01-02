import { z } from "zod";
import { connectorAuthPromptAnswerSchema, connectorAuthPromptListSchema } from "@shared/connectors/authPrompt";
import { connectorIdSchema, connectorStatusSchema } from "@shared/connectors/contracts";

/**
 * `POST /v1/connectors`: answers what a computer's connectors ask in a chat (an email to approve, a confirmation, a sign-in) and
 * connects services, from another device. Sent only to runtimes that list `connectors.manage`. The computer keeps every credential.
 * A sign-in page ends at an address on the computer itself, which another device cannot open, so the user brings that address back
 * and the computer checks that it belongs to the sign-in. Finishing takes as long as the person does, so clients ask again with `list`.
 */
const [, ...otherAnswers] = connectorAuthPromptAnswerSchema.options;
export const connectorAnswerSchema = z.discriminatedUnion("kind", otherAnswers);

export const remoteConnectorsRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("list") }).strict(),
  z.object({ kind: z.literal("answer"), answer: connectorAnswerSchema }).strict(),
  /** Adds a gallery service if it is missing, then starts its sign-in. */
  z.object({ kind: z.literal("connect"), galleryId: z.string().min(1).max(64) }).strict(),
  z.object({ kind: z.literal("sign-in"), connectorId: connectorIdSchema }).strict(),
  /** The address the browser ended on. It carries a one-time code, so it is never logged. */
  z.object({ kind: z.literal("finish-sign-in"), connectorId: connectorIdSchema, callbackUrl: z.string().trim().min(1).max(8192) }).strict(),
  z.object({ kind: z.literal("cancel-sign-in"), connectorId: connectorIdSchema }).strict()
]);

export const remoteConnectorSchema = z.object({
  id: connectorIdSchema,
  name: z.string().min(1),
  /** The name its tools are listed under in a thread. */
  serverName: z.string().min(1),
  /** The gallery service it connects to, if it is one. */
  galleryId: z.string().min(1).nullable(),
  status: connectorStatusSchema,
  message: z.string().min(1).nullable(),
  /** False for services that can only be signed in to on the computer itself. */
  canSignIn: z.boolean()
}).strict();

export const connectorSignInStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("starting") }).strict(),
  z.object({ status: z.literal("waiting"), url: z.url({ protocol: /^https?$/ }) }).strict(),
  z.object({ status: z.literal("checking") }).strict(),
  z.object({ status: z.literal("failed"), message: z.string().min(1) }).strict()
]);

/** Every answer is the state afterwards. A sign-in that succeeded is gone from `signIns` and its connector is connected. */
export const remoteConnectorsResponseSchema = z.object({
  prompts: connectorAuthPromptListSchema,
  connectors: z.array(remoteConnectorSchema),
  signIns: z.array(z.object({ connectorId: connectorIdSchema, state: connectorSignInStateSchema }).strict())
}).strict();
