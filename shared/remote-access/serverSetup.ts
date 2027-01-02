import { z } from "zod";
import { roleSelectionSchema } from "@shared/personalization/contracts";
import { installationIdSchema, runtimeNameSchema } from "./directory";
import { serverLinkSchema, serverOfferSchema } from "./serverLink";

/**
 * Adding a server from a phone. The phone starts a setup and passes its one-time code to the server over SSH; the server
 * uses the code to join the account by itself, so the phone may go away once the install has started.
 */
export const SERVER_SETUP_LIMITS = Object.freeze({
  /** How long a server has to use the code. */
  codeLifetimeMs: 30 * 60_000,
  /** How long a server that used the code has to confirm before its registration is checked. */
  confirmMs: 10 * 60_000,
  /** How long a setup's outcome can still be read. */
  retentionMs: 24 * 60 * 60_000,
  messageMaxLength: 300
});

export const serverSetupIdSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/, "Invalid setup ID");
/** The setup's ID and a 256-bit secret. Anyone holding it can add one server to the account until it is used or runs out. */
export const serverSetupCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/, "Invalid setup code");

export const serverSetupStepSchema = z.enum(["downloading", "installing", "starting"]);
const messageSchema = z.string().trim().min(1).max(SERVER_SETUP_LIMITS.messageMaxLength);

export const startServerSetupRequestSchema = z.object({ role: roleSelectionSchema }).strict();
export const startServerSetupResponseSchema = z.object({
  setupId: serverSetupIdSchema, code: serverSetupCodeSchema, expiresAt: z.string().datetime()
}).strict();

export const serverSetupStateSchema = z.discriminatedUnion("status", [
  /** `step` is null until the server first reports. */
  z.object({ status: z.literal("installing"), step: serverSetupStepSchema.nullable() }).strict(),
  z.object({ status: z.literal("linking") }).strict(),
  z.object({ status: z.literal("linked"), installationId: installationIdSchema, name: runtimeNameSchema }).strict(),
  z.object({ status: z.literal("failed"), message: messageSchema }).strict(),
  z.object({ status: z.literal("cancelled") }).strict(),
  z.object({ status: z.literal("expired") }).strict()
]);
export const serverSetupResponseSchema = z.object({ setup: serverSetupStateSchema }).strict();

export const redeemServerSetupRequestSchema = z.object({ code: serverSetupCodeSchema, offer: serverOfferSchema }).strict();
export const redeemServerSetupResponseSchema = z.object({ link: serverLinkSchema }).strict();

export const serverSetupReportSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("step"), step: serverSetupStepSchema }).strict(),
  z.object({ kind: z.literal("linked") }).strict(),
  z.object({ kind: z.literal("failed"), message: messageSchema }).strict()
]);
export const reportServerSetupRequestSchema = z.object({ code: serverSetupCodeSchema, report: serverSetupReportSchema }).strict();
export const reportServerSetupResponseSchema = z.object({ received: z.literal(true) }).strict();

export const SERVER_SETUP_ROUTES = Object.freeze({
  start: "/v1/server-setups",
  setup: (setupId: string) => `/v1/server-setups/${encodeURIComponent(setupId)}`,
  /** Called by the server, which has the code instead of a sign-in. */
  redeem: "/v1/server-setups/redeem",
  report: "/v1/server-setups/report"
});
