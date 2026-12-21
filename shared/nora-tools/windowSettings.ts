import { z } from "zod";
import { appearanceSchema } from "@shared/settings-sync/contracts";

// This bridge serves agent settings only. Credentials and account details stay in the window.
export const agentAppearanceSchema = appearanceSchema.pick({
  themeMode: true, colorTheme: true, accentColor: true, uiFontId: true, terminalThemeId: true, terminalFontId: true
});
export const localSettingsSchema = z.object({
  defaultIdeId: z.string().nullable(), forceMacTitleBarPreview: z.boolean()
}).strict();
export const windowSettingsSchema = z.object({ appearance: agentAppearanceSchema, local: localSettingsSchema }).strict();
export const windowSettingsPatchSchema = z.object({ appearance: agentAppearanceSchema.partial().optional(), local: localSettingsSchema.partial().optional() }).strict();
export const windowSettingsRequestSchema = z.object({ id: z.string(), patch: windowSettingsPatchSchema }).strict();
export const windowSettingsReplySchema = z.discriminatedUnion("status", [
  z.object({ id: z.string(), status: z.literal("success"), settings: windowSettingsSchema }).strict(),
  z.object({ id: z.string(), status: z.literal("error"), message: z.string() }).strict()
]);
export const WINDOW_SETTINGS_CHANNELS = { request: "app:window-settings-request", reply: "app:window-settings-reply" } as const;
