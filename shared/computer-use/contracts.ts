import { z } from "zod";

const nonEmpty = z.string().min(1);

export const desktopPermissionStateSchema = z.enum(["granted", "denied", "unknown"]);

export const desktopPermissionsStatusSchema = z.object({
  accessibility: desktopPermissionStateSchema,
  screenRecording: desktopPermissionStateSchema
}).strict();

export const computerUseGrantScopeSchema = z.enum(["thread", "session"]);

export const authorizedWindowGrantSchema = z.object({
  windowId: nonEmpty,
  appName: nonEmpty,
  windowTitle: z.string(),
  scope: computerUseGrantScopeSchema,
  conversationId: nonEmpty.optional(),
  grantedAt: nonEmpty
}).strict();

export const computerUseAuthPromptSchema = z.object({
  id: nonEmpty,
  conversationIds: z.array(nonEmpty).min(1),
  windowId: nonEmpty,
  appName: nonEmpty,
  windowTitle: z.string(),
  action: nonEmpty,
  reason: nonEmpty.optional(),
  createdAt: nonEmpty
}).strict();

export const computerUseAuthPromptListSchema = z.array(computerUseAuthPromptSchema);

export const computerUseInstallPhaseSchema = z.enum([
  "idle",
  "checking",
  "downloading",
  "verifying",
  "extracting",
  "complete",
  "error"
]);

export const computerUseInstallProgressSchema = z.object({
  phase: computerUseInstallPhaseSchema,
  message: z.string(),
  version: z.string().optional(),
  bytesReceived: z.number().nonnegative().optional(),
  totalBytes: z.number().positive().optional(),
  percent: z.number().min(0).max(100).optional(),
  error: z.string().optional()
}).strict();

export const computerUseStatusSchema = z.object({
  enabled: z.boolean(),
  allowBots: z.boolean(),
  driverAvailable: z.boolean(),
  driverPath: z.string().nullable(),
  driverError: z.string().optional(),
  installProgress: computerUseInstallProgressSchema,
  permissions: desktopPermissionsStatusSchema,
  authorizedWindows: z.array(authorizedWindowGrantSchema),
  pendingPrompts: computerUseAuthPromptListSchema
}).strict();

export const computerUseAuthAnswerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("allow-thread"), promptId: nonEmpty }).strict(),
  z.object({ kind: z.literal("allow-session"), promptId: nonEmpty }).strict(),
  z.object({ kind: z.literal("decline"), promptId: nonEmpty }).strict()
]);

export const browserPauseModeSchema = z.enum(["control", "input"]);

export const browserPausePromptSchema = z.object({
  id: nonEmpty,
  conversationIds: z.array(nonEmpty).min(1),
  pageId: nonEmpty,
  webContentsId: z.number().int().optional(),
  mode: browserPauseModeSchema,
  reason: nonEmpty,
  inputLabel: nonEmpty.optional(),
  placeholder: nonEmpty.optional(),
  secret: z.boolean().optional(),
  createdAt: nonEmpty
}).strict();

export const computerUseGatewayChannel = "computer-use:gateway";
export const computerUsePromptsChangedChannel = "computer-use:prompts-changed";
export const computerUseStatusChangedChannel = "computer-use:status-changed";
export const computerUseOpenBrowserTabChannel = "computer-use:open-browser-tab";
export const computerUseCloseBrowserTabChannel = "computer-use:close-browser-tab";
export const computerUseBrowserActivityChannel = "computer-use:browser-activity";
export const computerUseBrowserPauseChangedChannel = "computer-use:browser-pause-changed";

export const computerUseGatewayRequestSchema = z.union([
  z.object({ kind: z.literal("status") }).strict(),
  z.object({ kind: z.literal("pending") }).strict(),
  z.object({ kind: z.literal("install-driver") }).strict(),
  z.object({ kind: z.literal("revoke-window"), windowId: nonEmpty }).strict(),
  z.object({ kind: z.literal("revoke-all") }).strict(),
  z.object({ kind: z.literal("open-permission-settings"), permission: z.enum(["accessibility", "screen-recording"]) }).strict(),
  z.object({ kind: z.literal("resume-browser-pause"), promptId: nonEmpty, userInput: z.string().max(50_000).optional() }).strict(),
  z.object({ kind: z.literal("cancel-browser-pause"), promptId: nonEmpty }).strict(),
  computerUseAuthAnswerSchema
]);

export const computerUseGatewayReplySchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    status: computerUseStatusSchema
  }).strict(),
  z.object({
    ok: z.literal(false),
    message: nonEmpty
  }).strict()
]);
