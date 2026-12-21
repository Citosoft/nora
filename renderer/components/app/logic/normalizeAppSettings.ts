import { parseMailSources } from "@shared/focus/mail";
import { parseTriageLimits } from "@shared/focus/limits";
import { normalizeUiFontSize } from "@shared/appearance/fontSize";
import { normalizeGlassIntensity } from "@shared/appearance/glassIntensity";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "@shared/appTypes";
import { parseDesktopLifecycleSettings } from "@shared/desktop-lifecycle/settings";
import { parseNotchIslandSettings } from "@shared/island/settings";
import { parseVoiceSettings } from "@shared/voice/settings";
import { parseAiSimpleTaskProvider, parseMemoryReviewSettings, parseRuntimeModelByProvider } from "@shared/ai/settings";

export function normalizeAppSettings(candidate: AppSettings): AppSettings {
  const preferredProvider =
    candidate.ai?.preferredProvider === "openai" ||
    candidate.ai?.preferredProvider === "google" ||
    candidate.ai?.preferredProvider === "anthropic"
      ? candidate.ai.preferredProvider
      : DEFAULT_APP_SETTINGS.ai.preferredProvider;

  return {
    ...DEFAULT_APP_SETTINGS,
    ...candidate,
    uiFontSize: normalizeUiFontSize(candidate.uiFontSize),
    glassIntensity: normalizeGlassIntensity(candidate.glassIntensity),
    lifecycle: parseDesktopLifecycleSettings(candidate.lifecycle),
    notchIsland: parseNotchIslandSettings(candidate.notchIsland),
    terminalQuickLaunchDefaults: {
      ...DEFAULT_APP_SETTINGS.terminalQuickLaunchDefaults,
      ...candidate.terminalQuickLaunchDefaults
    },
    terminalPresets: Array.isArray(candidate.terminalPresets) ? candidate.terminalPresets : DEFAULT_APP_SETTINGS.terminalPresets,
    ai: {
      preferredProvider,
      apiKeys: {
        ...DEFAULT_APP_SETTINGS.ai.apiKeys,
        ...(candidate.ai?.apiKeys ?? {})
      },
      modelByProvider: {
        ...DEFAULT_APP_SETTINGS.ai.modelByProvider,
        ...(candidate.ai?.modelByProvider ?? {})
      },
      homeMailSources: parseMailSources(candidate.ai?.homeMailSources),
      homeTriageEnabled: candidate.ai?.homeTriageEnabled === true,
      homeTriageLimits: parseTriageLimits(candidate.ai?.homeTriageLimits),
      simpleTaskProvider: parseAiSimpleTaskProvider(candidate.ai?.simpleTaskProvider),
      localLlmModelId:
        candidate.ai?.localLlmModelId === "qwen2.5-0.5b-instruct" || candidate.ai?.localLlmModelId === "smollm2-360m-instruct"
          ? candidate.ai.localLlmModelId
          : DEFAULT_APP_SETTINGS.ai.localLlmModelId,
      runtimeModelByProvider: parseRuntimeModelByProvider(candidate.ai?.runtimeModelByProvider),
      memoryReview: parseMemoryReviewSettings(candidate.ai?.memoryReview, parseAiSimpleTaskProvider(candidate.ai?.simpleTaskProvider))
    },
    voice: parseVoiceSettings(candidate.voice)
  };
}
