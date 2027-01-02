import { z } from "zod";

/**
 * `POST /v1/software`: what a computer runs and whether it is up to date, and updating it from another device. Sent only to
 * runtimes that list `software.update`. An update can outlast a request through the tunnel, so it is started and then read
 * again. A client names what to update; the computer decides how, and never runs a command it was sent. Replies are not
 * strict, so a newer runtime can say more.
 */
const providerId = z.string().min(1).max(64);
const version = z.string().min(1).max(64);
const words = z.string().min(1).max(500);

export const softwareRequestSchema = z.discriminatedUnion("kind", [
  /** `recheck` looks for new releases now instead of answering from the last check. */
  z.object({ kind: z.literal("read"), recheck: z.boolean() }).strict(),
  z.object({ kind: z.literal("update-providers"), providerIds: z.array(providerId).min(1).max(32) }).strict(),
  /** Installs a provider that is reported as `not-installed`. */
  z.object({ kind: z.literal("install-provider"), providerId }).strict(),
  /** Downloads Nora's own update; it is installed when the app next restarts. */
  z.object({ kind: z.literal("update-app") }).strict()
]);

export const providerUpdateStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("current") }),
  z.object({ status: z.literal("available") }),
  /** Its newest release could not be looked up, but its own updater can look. */
  z.object({ status: z.literal("unknown") }),
  /** Installed by Nora, which updates it along with itself. */
  z.object({ status: z.literal("with-nora") }),
  /** Nora cannot update it there; `reason` says why. */
  z.object({ status: z.literal("manual"), reason: words }),
  /** Nora can download it there by itself. */
  z.object({ status: z.literal("not-installed") }),
  /** `waiting`, `updating` and `failed` are about installing it while it is not installed. */
  z.object({ status: z.literal("waiting") }),
  z.object({ status: z.literal("updating") }),
  z.object({ status: z.literal("failed"), message: words })
]);
export const providerSoftwareSchema = z.object({
  id: providerId,
  label: z.string().min(1).max(120),
  installed: z.boolean(),
  version: version.nullable(),
  latest: version.nullable(),
  update: providerUpdateStateSchema
});
export const appSoftwareSchema = z.object({
  version,
  latest: version.nullable(),
  /** `ready` is downloaded and waiting for a restart; `manual` updates outside the app. */
  status: z.enum(["current", "available", "downloading", "ready", "manual", "unknown"]),
  releaseUrl: z.url({ protocol: /^https$/ }).nullable()
});
export const softwareSchema = z.object({
  checkedAt: z.string().datetime(),
  providers: z.array(providerSoftwareSchema).max(64),
  /** Null where Nora cannot update itself, such as on servers older than 2.5, which a desktop updates over SSH. */
  app: appSoftwareSchema.nullable()
});

/** The window's requests: a null `runtimeId` is this computer. */
export const softwareChannel = "software:request";
export const computerSoftwareRequestSchema = z.object({ runtimeId: z.string().min(1).max(512).nullable(), request: softwareRequestSchema }).strict();
export const computerSoftwareReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), software: softwareSchema }).strict(),
  z.object({ ok: z.literal(false), message: z.string().min(1) }).strict()
]);
