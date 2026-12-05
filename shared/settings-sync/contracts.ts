import { z } from "zod";
import { idleCompactionModeSchema, roleSelectionSchema, threadPreferencesSchema } from "@shared/personalization/contracts";
import { providerKindSchema } from "@shared/providers/providerKinds";
import { COLOR_THEME_IDS } from "@shared/appearance/colorThemes";
import { ACCENT_COLOR_IDS } from "@shared/appearance/accentColors";
import { MAX_GLASS_INTENSITY, MIN_GLASS_INTENSITY } from "@shared/appearance/glassIntensity";

const model = z.object({ kind: providerKindSchema, model: z.string().min(1).max(512) }).strict().nullable();
export const appearanceSchema = z.object({
  themeMode: z.enum(["system", "light", "dark"]), colorTheme: z.enum(COLOR_THEME_IDS), accentColor: z.enum(ACCENT_COLOR_IDS),
  uiFontId: z.enum(["system", "sf-pro", "inter", "geist", "manrope", "dm-sans", "space-grotesk", "outfit", "plus-jakarta-sans"]),
  terminalThemeId: z.enum(["app", "vscode-dark", "dracula", "solarized-dark", "solarized-light"]),
  terminalFontId: z.enum(["ibm-plex-mono", "jetbrains-mono", "fira-code", "cascadia-mono", "source-code-pro", "space-mono"]),
  userDisplayName: z.string().trim().max(256)
}).strict();
/** An explicit allowlist: never serialize AppSettings or renderer storage wholesale. */
export const portableSettingsSchema = appearanceSchema.extend({
  defaultSplitViewGridColumns: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  defaultSplitViewGridRows: z.union([z.literal(1), z.literal(2)]),
  rememberLastSplitViewPerWorkspace: z.boolean(), confirmSplitViewDelete: z.boolean(), showWorkspaceSessionTabs: z.boolean(),
  agentCompletionNotificationsEnabled: z.boolean(), phonePushNotificationsEnabled: z.boolean(), openInternalBrowserOnNewPortDetection: z.boolean(),
  fileEditorThemeId: z.enum(["default", "high-contrast"]),
  uiFontSize: z.union([z.literal(14), z.literal(16), z.literal(18), z.literal(20)]),
  glassIntensity: z.number().int().min(MIN_GLASS_INTENSITY).max(MAX_GLASS_INTENSITY),
  threadBackdrop: z.object({ animated: z.boolean(), scope: z.enum(["new", "all"]) }).strict(),
  defaultRole: roleSelectionSchema.nullable(), idleCompaction: idleCompactionModeSchema,
  threadModel: model, subagentModel: model,
  ...threadPreferencesSchema.omit({ subagentModel: true }).shape
}).strict();
export const settingKeySchema = portableSettingsSchema.keyof();
export const syncEntrySchema = z.object({ value: z.string().max(2048), updatedAt: z.number().int().nonnegative(), deviceId: z.string().min(1).max(64) }).strict();
export const syncEntriesSchema = z.partialRecord(settingKeySchema, syncEntrySchema);
export const syncDocumentSchema = z.object({ version: z.literal(1), entries: syncEntriesSchema }).strict();
export const syncStateSchema = z.object({
  enabled: z.boolean(), phase: z.enum(["signed-out", "off", "idle", "pending", "syncing", "error"]),
  lastSyncedAt: z.number().nullable(), message: z.string().nullable()
}).strict();
export const syncAppliedSchema = z.object({ values: portableSettingsSchema.partial(), expected: portableSettingsSchema }).strict();
export const syncRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("read") }).strict(),
  z.object({ kind: z.literal("set-enabled"), enabled: z.boolean() }).strict(),
  z.object({ kind: z.literal("sync") }).strict(),
  z.object({ kind: z.literal("appearance"), appearance: appearanceSchema }).strict()
]);
export const SYNC_CHANNELS = { request: "settings-sync:request", changed: "settings-sync:changed", applied: "settings-sync:applied" } as const;
