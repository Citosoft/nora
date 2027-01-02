import { z } from "zod";
import { serverLinkSchema } from "@shared/remote-access/serverLink";

export const controlRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("status") }).strict(),
  z.object({ kind: z.literal("identity") }).strict(),
  z.object({ kind: z.literal("offer") }).strict(),
  z.object({ kind: z.literal("link"), link: serverLinkSchema }).strict(),
  z.object({ kind: z.literal("unlink") }).strict(),
  z.object({ kind: z.literal("add-project"), path: z.string().min(1).max(4096) }).strict()
]);

export const controlReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), value: z.unknown() }).strict(),
  z.object({ ok: z.literal(false), message: z.string() }).strict()
]);
