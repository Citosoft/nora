import { z } from "zod";

export const homeFocusChannel = "focus:home";
export const homeFocusCommandChannel = "focus:command";
export const FOCUS_SOURCE_LIMIT = 80;
export const focusBucketSchema = z.enum(["top", "action", "waiting"]);
export const externalSignalKindSchema = z.enum(["pr", "issue", "chat", "deploy", "git", "note"]);
export const focusInputSchema = z.object({
  ref: z.string().min(1).max(1024),
  kind: z.enum(["thread", "request", "workflow", "approval", "alert", "connection", "task", "event", "routine", "pr", "issue", "chat", "deploy", "git", "note"]),
  source: z.string().max(120), title: z.string().max(180), detail: z.string().max(600), at: z.string().max(50)
}).strict();
const credential = z.string().max(4096).nullish();
export const homeRequestSchema = z.object({
  items: z.array(focusInputSchema).max(FOCUS_SOURCE_LIMIT),
  /** The window holds the saved GitHub and GitLab tokens, so each review carries them to main. */
  forge: z.object({ githubToken: credential, gitlabToken: credential, gitlabHost: credential }).strict()
}).strict();
export const UNREAD_REPOSITORY_LIMIT = 6;
export const unreadRepositorySchema = z.object({ name: z.string().max(120), reason: z.string().max(240) }).strict();
export const homeFocusCommandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("done"), key: z.string().min(1).max(256) }).strict(),
  z.object({ kind: z.literal("snooze"), key: z.string().min(1).max(256), until: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal("mute"), key: z.string().min(1).max(256), pattern: z.string().trim().min(1).max(160) }).strict(),
  z.object({ kind: z.literal("restore-hidden") }).strict(),
  z.object({ kind: z.literal("clear-mutes") }).strict()
]);
export const gmailUrlSchema = z.url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.origin === "https://mail.google.com" && !url.username && !url.password && url.pathname.startsWith("/mail/");
});
export const outlookUrlSchema = z.url().refine((value) => {
  const url = new URL(value);
  return ["https://outlook.office.com", "https://outlook.live.com", "https://outlook.office365.com"].includes(url.origin)
    && !url.username && !url.password && /^\/(mail|owa)\//.test(url.pathname);
});
export const externalUrlSchema = z.url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (url.protocol === "https:" || url.protocol === "http:" || url.protocol === "obsidian:")
    && !url.username && !url.password;
});
const action = {
  id: z.string().min(1),
  key: z.string().min(1),
  title: z.string().max(120),
  summary: z.string().max(200),
  bucket: focusBucketSchema.default("action"),
  workspaceId: z.string().min(1).max(512).optional()
};
const review = z.object({
  actions: z.array(z.discriminatedUnion("kind", [
    z.object({ ...action, kind: z.literal("home"), ref: focusInputSchema.shape.ref }).strict(),
    z.object({ ...action, kind: z.literal("mail"), sender: z.string().max(200),
      previewOnly: z.boolean(), receivedAt: z.iso.datetime(), account: z.string().max(120), subject: z.string().max(180),
      url: z.union([gmailUrlSchema, outlookUrlSchema]).nullable() }).strict(),
    z.object({ ...action, kind: z.literal("external"), category: externalSignalKindSchema,
      source: z.string().max(120), at: z.string().max(50), url: externalUrlSchema.nullable() }).strict()
  ])),
  brief: z.string().max(280).optional(),
  hiddenCount: z.number().int().nonnegative().optional(),
  mutedCount: z.number().int().nonnegative().optional(),
  unreadRepositories: z.array(unreadRepositorySchema).max(UNREAD_REPOSITORY_LIMIT).optional(),
  mail: z.enum(["unselected", "not-connected", "needs-sign-in", "incomplete", "failed"]).optional()
}).strict();

export const homeFocusSchema = z.discriminatedUnion("status", [
  review.extend({ status: z.enum(["disabled", "model-unavailable", "ready", "incomplete", "failed"]) }),
  review.extend({
    status: z.literal("limited"),
    reason: z.enum(["interval", "daily"]),
    nextReviewAt: z.number().int().positive()
  })
]);
