import { z } from "zod";
import { roleSelectionSchema } from "@shared/personalization/contracts";
import { installationIdSchema, provisionRuntimeResponseSchema, runtimeNameSchema, runtimePortSchema } from "@shared/remote-access/directory";

/**
 * How a server joins an account: it offers itself, something acting for the signed-in user registers it, and it receives only
 * its own tunnel credential, never the user's Nora sign-in. A desktop does this over SSH; a phone starts a server setup
 * (`serverSetup.ts`) and the account service does it.
 */
export const SERVER_LINK_PROTOCOL = 1;

export const serverOfferSchema = z.object({
  protocol: z.literal(SERVER_LINK_PROTOCOL),
  installationId: installationIdSchema, name: runtimeNameSchema, port: runtimePortSchema,
  runtimeVersion: z.string().min(1).max(64)
}).strict();

/** Which server this is and whose, for a desktop about to update or add it; answered whether or not it is linked. */
export const serverDescriptionSchema = z.object({
  installationId: installationIdSchema, name: runtimeNameSchema,
  /** Null while it is not linked. */
  ownerId: z.string().min(1).max(128).nullable()
}).strict();

export const serverIdentitySchema = z.object({
  ownerId: z.string().min(1).max(128),
  /** Account service whose public keys verify the owner's devices; development and installed builds use different ones. */
  issuer: z.url({ protocol: /^https$/ })
}).strict();

export const serverLinkSchema = serverIdentitySchema.extend({
  protocol: z.literal(SERVER_LINK_PROTOCOL),
  registration: provisionRuntimeResponseSchema,
  /** The user's own role, so threads can start on a server nobody has set up by hand. */
  role: roleSelectionSchema
}).strict();
