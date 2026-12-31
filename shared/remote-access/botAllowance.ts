import { z } from "zod";

/**
 * `POST /v1/bots/allowance`: a desktop says how long the account may use bots on this server, which pauses them by itself once
 * that has passed. Null is no limit. Sent only to runtimes that list `bots.allowance`, which desktops never do.
 */
export const botAllowanceRequestSchema = z.object({ until: z.string().datetime().nullable() }).strict();
/** Bots set up there, Nora not included, so the desktop knows when a trial begins. */
export const botAllowanceResponseSchema = z.object({ bots: z.number().int().nonnegative() });
