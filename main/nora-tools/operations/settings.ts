import type { NoraSettingsOperations } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions, NoraSettingsOptions } from "@main/types/nora-tools/operations.types";
import { agentSettingsPatchSchema, agentSettingsSchema } from "@shared/nora-tools/settings";
import { threadPreferences } from "@shared/personalization/threads";

export function createSettingsOperations(options: Pick<NoraToolOperationOptions, "boot"> & NoraSettingsOptions): NoraSettingsOperations {
  const read: NoraSettingsOperations["read"] = async () => {
    const window = await options.windowSettings?.request({});
    const sync = await options.settingsSync?.request({ kind: "read" });
    const settings = options.readSettings();
    const { personalization } = settings;
    const result = agentSettingsSchema.safeParse({
      general: settings, personalization, appearance: window?.appearance, local: window?.local, syncEnabled: sync?.enabled,
      threads: { ...threadPreferences(personalization), idleCompaction: personalization.idleCompaction ?? "suggest",
        threadModel: personalization.threadModel ?? null }
    });
    // Validation diagnostics can contain stored values. Never send them to the model.
    if (!result.success) throw new Error("Nora could not read the available preferences.");
    return result.data;
  };
  return {
    read,
    async update(input) {
      const patch = agentSettingsPatchSchema.parse(input);
      for (const model of [patch.threads?.threadModel, patch.threads?.subagentModel]) {
        if (model && !options.boot().providers.some((provider) => provider.kind === model.kind && provider.instanceId === model.instanceId)) {
          throw new Error(`No installed provider matches ${model.instanceId}. Use list_models to find providers.`);
        }
      }
      // Checked before anything is saved, so a refused patch changes nothing.
      if ((patch.appearance || patch.local) && !options.windowSettings) throw new Error("Appearance and window settings are not available on this computer.");
      if (patch.syncEnabled !== undefined && !options.settingsSync) throw new Error("Settings sync is not available on this computer.");
      if (patch.general || patch.threads || patch.personalization) {
        const saved = await options.updateSettings((current) => {
          const { idleCompaction, threadModel, ...threads } = patch.threads ?? {};
          const personalization = { ...current.personalization, ...patch.personalization,
            threads: { ...current.personalization.threads, ...threads },
            ...(idleCompaction !== undefined ? { idleCompaction } : {}) };
          if (threadModel === null) delete personalization.threadModel;
          else if (threadModel !== undefined) personalization.threadModel = threadModel;
          const general = patch.general;
          return { ...current, ...general, personalization,
            ai: { ...current.ai, ...general?.ai,
              modelByProvider: { ...current.ai.modelByProvider, ...general?.ai?.modelByProvider } },
            voice: { ...current.voice, ...general?.voice },
            lifecycle: { ...current.lifecycle, ...general?.lifecycle },
            notchIsland: { ...current.notchIsland, ...general?.notchIsland },
            terminalQuickLaunchDefaults: { ...current.terminalQuickLaunchDefaults, ...general?.terminalQuickLaunchDefaults }
          };
        });
        options.onSettingsChanged(saved);
      }
      if (patch.appearance || patch.local) await options.windowSettings?.request({ appearance: patch.appearance, local: patch.local });
      if (patch.syncEnabled !== undefined) await options.settingsSync?.request({ kind: "set-enabled", enabled: patch.syncEnabled });
      return read();
    }
  };
}
