import { z } from "zod";
import { orgActionSchema } from "./actions";
import { orgServerErrorCodeSchema } from "./errors";
import { orgServerEventSchema } from "./events";
import { inviteLinkSchema, orgIdSchema, orgSummarySchema } from "./organizations";
import { serverOriginSchema } from "./serverTokens";
import { sharedThreadLinkSchema } from "./threads";

/** Renderer ↔ main contract for organisations. Main owns server tokens, HTTP and the live sockets. */
export const organizationChannel = "organization:request";
/** Main pushes the whole view whenever servers, sign-in or the org list change. */
export const organizationChangedChannel = "organization:changed";
/** Main forwards each live event an org server sends. */
export const organizationEventChannel = "organization:event";

const SERVER_ERROR_MAX_LENGTH = 300;

export const orgServerViewSchema = z.object({
  origin: serverOriginSchema,
  /** The name the server reports in discovery; the origin's host until it has been reached. */
  name: z.string().min(1).max(120),
  isNoraCloud: z.boolean(),
  /** Whether the server says its organisations can be managed in a browser; false until it has been reached. */
  hasWebAdmin: z.boolean(),
  status: z.enum(["loading", "ready", "error", "signed-out"]),
  error: z.string().max(SERVER_ERROR_MAX_LENGTH).nullable(),
  orgs: z.array(orgSummarySchema)
}).strict();

/** One org on one server: what the session's active org is stored and requested as. */
export const orgRefSchema = z.object({ server: serverOriginSchema, orgId: orgIdSchema }).strict();

export const organizationViewSchema = z.object({
  signedIn: z.boolean(),
  servers: z.array(orgServerViewSchema),
  /** The org that governs this session; main resolves it (the saved choice, else the first org) so every surface agrees. */
  activeOrg: orgRefSchema.nullable(),
  /** An invite opened from a link and waiting for the user to accept or dismiss it. */
  pendingInvite: inviteLinkSchema.nullable()
}).strict();

export const organizationEventSchema = z.object({
  server: serverOriginSchema,
  orgId: orgIdSchema,
  event: orgServerEventSchema
}).strict();

const linkTextSchema = z.string().trim().min(1).max(2048);

export const organizationRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("view") }).strict(),
  /** Refetches every server's org list. */
  z.object({ kind: z.literal("refresh") }).strict(),
  /** Adds a self-hosted server after checking its discovery document. Accepts a bare host or a URL. */
  z.object({ kind: z.literal("add-server"), server: z.string().trim().min(1).max(2048) }).strict(),
  /** Forgets a self-hosted server; Nora Cloud cannot be removed. */
  z.object({ kind: z.literal("remove-server"), server: serverOriginSchema }).strict(),
  /** Opens a pasted invite link (web or `nora://join`) as the pending invite. */
  z.object({ kind: z.literal("open-invite"), link: linkTextSchema }).strict(),
  z.object({ kind: z.literal("dismiss-invite") }).strict(),
  /** Chooses the active org; null clears the choice so the first org applies. */
  z.object({ kind: z.literal("select-org"), org: orgRefSchema.nullable() }).strict(),
  /** Accepts the pending invite, adding its server if it is new. */
  z.object({ kind: z.literal("accept-invite") }).strict(),
  z.object({ kind: z.literal("run"), server: serverOriginSchema, action: orgActionSchema }).strict(),
  /** Lists persisted links between local conversations and shared org threads. */
  z.object({ kind: z.literal("list-thread-links") }).strict(),
  z.object({ kind: z.literal("save-thread-link"), link: sharedThreadLinkSchema }).strict(),
  z.object({ kind: z.literal("delete-thread-link"), conversationId: z.string().min(1).max(256) }).strict()
]);

export const organizationReplySchema = z.union([
  z.object({ ok: z.literal(true), view: organizationViewSchema }).strict(),
  /** The server's response to a `run`; the bridge validates it against the action's result schema. */
  z.object({ ok: z.literal(true), result: z.json() }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1), code: orgServerErrorCodeSchema.nullable() }).strict()
]);
