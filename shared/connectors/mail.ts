import { z } from "zod";

export const mailDraftSchema = z.object({
  to: z.email().max(254),
  subject: z.string().trim().min(1).max(160).regex(/^[^\p{Cc}\p{Bidi_Control}\u2028\u2029]+$/u),
  body: z.string().min(1).max(2000).regex(/^[^\x00-\x08\x0b-\x1f\x7f-\x9f\p{Bidi_Control}]+$/u)
}).strict();

export const MAIL_URLS = {
  imap: "nora-mail://imap",
  apple: "nora-mail://apple",
  microsoft: "nora-mail://microsoft",
  fastmail: "https://api.fastmail.com/mcp"
} as const;

export const MAIL_PRESETS = {
  Fastmail: { imap: "imap.fastmail.com", smtp: "smtp.fastmail.com", port: 465 },
  Yahoo: { imap: "imap.mail.yahoo.com", smtp: "smtp.mail.yahoo.com", port: 465 },
  iCloud: { imap: "imap.mail.me.com", smtp: "smtp.mail.me.com", port: 587 }
} as const;

const mailHost = z.string().trim().toLowerCase().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, "Enter the mail server hostname");

export const mailSettings = [
  z.object({ kind: z.literal("apple") }).strict(),
  z.object({ kind: z.literal("microsoft"), account: z.enum(["personal", "work"]) }).strict(),
  z.object({
    kind: z.literal("imap"),
    host: mailHost,
    smtp: z.object({ host: mailHost, port: z.union([z.literal(465), z.literal(587)]), from: z.email().max(254) }).strict().optional(),
    port: z.int().min(1).max(65535), user: z.string().trim().min(1, "Enter your email address or username").max(320)
  }).strict()
] as const;
export const mailAuthSchema = z.discriminatedUnion("kind", mailSettings);
export const mailInput = [mailSettings[0], mailSettings[1], mailSettings[2].extend({
  password: z.string().min(1, "Enter an app password").max(4096)
})] as const;
export const localMailUrl = z.enum([MAIL_URLS.apple, MAIL_URLS.microsoft, MAIL_URLS.imap]);
