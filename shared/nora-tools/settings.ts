import { notchIslandSettingsSchema } from "@shared/island/contracts";
import { providerKindSchema } from "@shared/providers/providerKinds";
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
const obsidianSettingsSchema = z.object({
  enabled: z.boolean(),
  vaults: z.array(z.object({ id: z.string(), name: z.string(), path: z.string() }).strict()),
  defaultVaultId: z.string().nullable(),
  workspaceBindings: z.record(z.string(), z.object({
    vaultId: z.string().nullable(),
    folder: z.string().nullable(),
    pinnedNotes: z.array(z.string())
  }).strict()),
  promptedWorkspaceIds: z.array(z.string())
}).strict().describe("Read-only: only the user can change Obsidian vault settings.");
const providerProfileSchema = z.object({
  id: z.string(),
  label: z.string(),
  providers: z.array(providerKindSchema),
  env: z.record(z.string(), z.string()),
  secretEnv: z.record(z.string(), z.string()).optional()
}).strict();
const externalSecretsSettingsSchema = z.object({
  providers: z.array(z.object({
    id: z.string(),
    kind: z.enum(["onepassword", "env"]),
    label: z.string(),
    enabled: z.boolean(),
    vault: z.string().optional(),
    executablePath: z.string().optional()
  }).strict()),
  references: z.array(z.object({
    name: z.string(),
    purpose: z.string(),
    providerId: z.string(),
    reference: z.string(),
    projectId: z.string().nullable()
  }).strict())
}).strict().describe("Read-only: only the user can change external secret provider settings.");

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
  computerUse: computerUseSettingsSchema,
  obsidian: obsidianSettingsSchema,
  providerProfiles: z.array(providerProfileSchema).describe("Read-only: only the user can change provider account profiles."),
  externalSecrets: externalSecretsSettingsSchema
}).strict();

export const agentSettingsSchema = z.object({
  general: generalSettingsSchema,
  appearance: appearanceSchema, local: localSettingsSchema, syncEnabled: z.boolean(),
  personalization: personalizationSchema.omit({ threads: true, idleCompaction: true, threadModel: true }),
  threads: threadPreferencesSchema.extend({ idleCompaction: idleCompactionModeSchema, threadModel: threadModelDefaultSchema.nullable() })
}).strict();
export const agentSettingsPatchSchema = z.object({
  // Consent, computer use, Obsidian, provider profile, and external secret settings must come from the user.
  general: generalSettingsSchema.omit({
    analyticsConsentStatus: true,
    usageStatisticsEnabled: true,
    computerUse: true,
    obsidian: true,
    providerProfiles: true,
    externalSecrets: true
  }).partial().extend({
    ai: aiSettingsSchema.partial().extend({ apiKeys: providerStrings.partial().optional(), modelByProvider: providerStrings.partial().optional() }).optional(),
    voice: voiceSettingsSchema.partial().optional(), terminalQuickLaunchDefaults: quickLaunchSchema.partial().optional(),
    lifecycle: lifecycleSchema.partial().optional(), notchIsland: notchIslandSettingsSchema.partial().optional()
  }).optional(),
  appearance: appearanceSchema.partial().optional(), local: localSettingsSchema.partial().optional(), syncEnabled: z.boolean().optional(),
  personalization: agentSettingsSchema.shape.personalization.partial().optional(),
  threads: agentSettingsSchema.shape.threads.partial().optional()
}).strict().refine((patch) => patch.syncEnabled !== undefined || [patch.general, patch.threads, patch.appearance, patch.local, patch.personalization].some((group) => group && Object.keys(group).length > 0),
  "Pass at least one setting to change.");
