import { notchIslandSettingsSchema } from "@shared/island/contracts";
import { z } from "zod";
import { portableSettingsSchema } from "@shared/settings-sync/contracts";
import { idleCompactionModeSchema, threadModelDefaultSchema, threadPreferencesSchema, personalizationSchema, presetRoleSchema } from "@shared/personalization/contracts";

import { agentAppearanceSchema, localSettingsSchema } from "./windowSettings";
import { LOCAL_VOICE_MODEL_IDS } from "../voice/localModels";
import { RUNTIME_PROVIDER_KINDS } from "@shared/providers/providerKinds";

const providerStrings = z.object({ openai: z.string(), google: z.string(), anthropic: z.string() }).strict();
const runtimeProviderSchema = z.enum(RUNTIME_PROVIDER_KINDS);
const aiSettingsSchema = z.object({
  preferredProvider: z.enum(["openai", "google", "anthropic"]), modelByProvider: providerStrings,
  simpleTaskProvider: z.enum(["cloud", "local", ...RUNTIME_PROVIDER_KINDS]),
  localLlmModelId: z.enum(["qwen2.5-0.5b-instruct", "smollm2-360m-instruct"]),
  runtimeModelByProvider: z.partialRecord(runtimeProviderSchema, z.string().trim().min(1).max(512).nullable()),
  memoryReview: z.object({ provider: z.enum(["cloud", ...RUNTIME_PROVIDER_KINDS]), runtimeModel: z.string().trim().min(1).max(512).nullable() }).strict()
}).strict();
const voiceSettingsSchema = z.object({ dictationProvider: z.enum(["openai", "local"]), localModelId: z.enum(LOCAL_VOICE_MODEL_IDS) }).strict();
const quickLaunchSchema = z.object({ name: z.string(), target: z.enum(["session-default", "root"]) }).strict();
const lifecycleSchema = z.object({
  keepRunningInBackground: z.boolean().describe("Keep Nora running in the tray when its window closes."),
  launchAtLogin: z.boolean().describe("Start Nora when the user signs in."),
  keepAwakeWithRelay: z.boolean().describe("Stop the computer going to sleep on its own while Nora Relay is active.")
}).strict();
const generalSettingsSchema = portableSettingsSchema.pick({
  defaultSplitViewGridColumns: true, defaultSplitViewGridRows: true, rememberLastSplitViewPerWorkspace: true,
  confirmSplitViewDelete: true, showWorkspaceSessionTabs: true, agentCompletionNotificationsEnabled: true,
  phonePushNotificationsEnabled: true, openInternalBrowserOnNewPortDetection: true, fileEditorThemeId: true, uiFontSize: true, glassIntensity: true, threadBackdrop: true
}).extend({
  hardwareAccelerationEnabled: z.boolean().describe("Requires an app restart to take effect."),
  otherComputerNotificationsEnabled: z.boolean().describe("Also notify on this computer when another of the user's computers needs them."),
  workspaceStateStorageMode: z.enum(["home", "repo"]),
  defaultAgentLaunchTarget: z.enum(["current-branch", "new", "existing", "branch-existing", "branch-new"]),
  preferredAgentToolId: z.string().trim().min(1).max(512).nullable(),
  analyticsConsentStatus: z.enum(["unknown", "granted", "declined"]).describe("Read-only: only the user can change analytics consent."),
  usageStatisticsEnabled: z.boolean().describe("Read-only: only the user can change anonymous usage statistics."),
  browserDataImportPromptSeen: z.boolean(), linuxAptSetupPromptDismissed: z.boolean(),
  terminalQuickLaunchDefaults: quickLaunchSchema,
  ai: aiSettingsSchema, voice: voiceSettingsSchema, lifecycle: lifecycleSchema, notchIsland: notchIslandSettingsSchema,
  computerUse: z.object({ enabled: z.boolean(), allowBots: z.boolean() }),
  obsidian: z.object({ enabled: z.boolean() })
}).strict();

const modelPreferences = personalizationSchema.pick({ noraChatModel: true, favoriteModels: true });
const roleId = z.object({ id: z.union([presetRoleSchema, z.literal("custom")]) });
const threads = threadPreferencesSchema.pick({
  toolOutputBudget: true, subagentModel: true, followUp: true, automaticTitles: true, automaticMemory: true,
  promptSuggestions: true, settleAfterDays: true, hideActivityAfterDays: true, claudeAutoCompactTokens: true
}).extend({ idleCompaction: idleCompactionModeSchema, threadModel: threadModelDefaultSchema.nullable() });

// Project both tool responses through explicit keys. Additional stored fields must never become readable by default.
export const agentSettingsSchema = z.object({
  general: generalSettingsSchema.extend({ ai: aiSettingsSchema.strip() }).strip(),
  /** Present only on hosts that have a window or sync settings. */
  appearance: agentAppearanceSchema.strip().optional(), local: localSettingsSchema.strip().optional(), syncEnabled: z.boolean().optional(),
  personalization: modelPreferences.extend({ defaultRole: roleId.nullable(), workspaceRoles: z.record(z.string(), roleId) }).strip(),
  threads: threads.strip()
});
export const agentSettingsPatchSchema = z.object({
  general: generalSettingsSchema.omit({
    analyticsConsentStatus: true, usageStatisticsEnabled: true, computerUse: true, obsidian: true
  }).partial().extend({
    ai: aiSettingsSchema.partial().extend({ modelByProvider: providerStrings.partial().optional() }).optional(),
    voice: voiceSettingsSchema.partial().optional(), terminalQuickLaunchDefaults: quickLaunchSchema.partial().optional(),
    lifecycle: lifecycleSchema.partial().optional(), notchIsland: notchIslandSettingsSchema.partial().optional()
  }).optional(),
  appearance: agentAppearanceSchema.partial().optional(), local: localSettingsSchema.partial().optional(), syncEnabled: z.boolean().optional(),
  personalization: modelPreferences.extend(personalizationSchema.pick({ defaultRole: true, workspaceRoles: true }).shape).partial().optional(),
  threads: threads.partial().optional()
}).strict().refine((patch) => patch.syncEnabled !== undefined || [patch.general, patch.threads, patch.appearance, patch.local, patch.personalization].some((group) => group && Object.keys(group).length > 0),
  "Pass at least one setting to change.");
