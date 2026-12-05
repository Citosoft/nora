import { notchIslandSettingsSchema } from "@shared/island/contracts";
import { z } from "zod";
import { portableSettingsSchema, appearanceSchema } from "@shared/settings-sync/contracts";
import { idleCompactionModeSchema, threadModelDefaultSchema, threadPreferencesSchema, personalizationSchema } from "@shared/personalization/contracts";

import { localSettingsSchema } from "./windowSettings";
import { LOCAL_VOICE_MODEL_IDS } from "../voice/localModels";

const providerStrings = z.object({ openai: z.string(), google: z.string(), anthropic: z.string() }).strict();
const aiSettingsSchema = z.object({
  preferredProvider: z.enum(["openai", "google", "anthropic"]), apiKeys: providerStrings, modelByProvider: providerStrings,
  simpleTaskProvider: z.enum(["cloud", "local", "codex", "claude"]),
  localLlmModelId: z.enum(["qwen2.5-0.5b-instruct", "smollm2-360m-instruct"]),
  runtimeModelByProvider: z.object({ codex: z.string().trim().min(1).max(512).nullable(), claude: z.string().trim().min(1).max(512).nullable() }).strict(),
  memoryReview: z.object({ provider: z.enum(["codex", "claude", "cloud"]), runtimeModel: z.string().trim().min(1).max(512).nullable() }).strict()
}).strict();
const voiceSettingsSchema = z.object({ dictationProvider: z.enum(["openai", "local"]), localModelId: z.enum(LOCAL_VOICE_MODEL_IDS) }).strict();
const quickLaunchSchema = z.object({ name: z.string(), target: z.enum(["session-default", "root"]) }).strict();
const lifecycleSchema = z.object({
  keepRunningInBackground: z.boolean().describe("Keep Nora running in the tray when its window closes."),
  launchAtLogin: z.boolean().describe("Start Nora when the user signs in.")
}).strict();
const computerUseSettingsSchema = z.object({
  enabled: z.boolean(),
  allowBots: z.boolean(),
  driverPath: z.string().trim().min(1).max(1024).nullable()
}).strict().describe("Read-only: only the user can change OS computer use settings.");

export const generalSettingsSchema = portableSettingsSchema.pick({
  defaultSplitViewGridColumns: true, defaultSplitViewGridRows: true, rememberLastSplitViewPerWorkspace: true,
  confirmSplitViewDelete: true, showWorkspaceSessionTabs: true, agentCompletionNotificationsEnabled: true,
  phonePushNotificationsEnabled: true, openInternalBrowserOnNewPortDetection: true, fileEditorThemeId: true, uiFontSize: true, glassIntensity: true, threadBackdrop: true
}).extend({
  hardwareAccelerationEnabled: z.boolean().describe("Requires an app restart to take effect."),
  workspaceStateStorageMode: z.enum(["home", "repo"]),
  defaultAgentLaunchTarget: z.enum(["current-branch", "new", "existing", "branch-existing", "branch-new"]),
  preferredAgentToolId: z.string().trim().min(1).max(512).nullable(),
  analyticsConsentStatus: z.enum(["unknown", "granted", "declined"]).describe("Read-only: only the user can change analytics consent."),
  usageStatisticsEnabled: z.boolean().describe("Read-only: only the user can change anonymous usage statistics."),
  browserDataImportPromptSeen: z.boolean(), linuxAptSetupPromptDismissed: z.boolean(),
  terminalQuickLaunchDefaults: quickLaunchSchema,
  terminalPresets: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), shellId: z.string().nullable().optional(), workingDirectory: z.string(), commands: z.array(z.string()) }).strict()),
  ai: aiSettingsSchema, voice: voiceSettingsSchema, lifecycle: lifecycleSchema, notchIsland: notchIslandSettingsSchema,
  computerUse: computerUseSettingsSchema
}).strict();

export const agentSettingsSchema = z.object({
  general: generalSettingsSchema,
  appearance: appearanceSchema, local: localSettingsSchema, syncEnabled: z.boolean(),
  personalization: personalizationSchema.omit({ threads: true, idleCompaction: true, threadModel: true }),
  threads: threadPreferencesSchema.extend({ idleCompaction: idleCompactionModeSchema, threadModel: threadModelDefaultSchema.nullable() })
}).strict();
export const agentSettingsPatchSchema = z.object({
  // Consent and OS computer use opt-in must come from the person, so agents can read them but never change them.
  general: generalSettingsSchema.omit({ analyticsConsentStatus: true, usageStatisticsEnabled: true, computerUse: true }).partial().extend({
    ai: aiSettingsSchema.partial().extend({ apiKeys: providerStrings.partial().optional(), modelByProvider: providerStrings.partial().optional() }).optional(),
    voice: voiceSettingsSchema.partial().optional(), terminalQuickLaunchDefaults: quickLaunchSchema.partial().optional(),
    lifecycle: lifecycleSchema.partial().optional(), notchIsland: notchIslandSettingsSchema.partial().optional()
  }).optional(),
  appearance: appearanceSchema.partial().optional(), local: localSettingsSchema.partial().optional(), syncEnabled: z.boolean().optional(),
  personalization: agentSettingsSchema.shape.personalization.partial().optional(),
  threads: agentSettingsSchema.shape.threads.partial().optional()
}).strict().refine((patch) => patch.syncEnabled !== undefined || [patch.general, patch.threads, patch.appearance, patch.local, patch.personalization].some((group) => group && Object.keys(group).length > 0),
  "Pass at least one setting to change.");
