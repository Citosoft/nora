import { isRuntimeProviderKind } from "@shared/providers/providerKinds";
import type { AiMemoryReviewProvider, AiMemoryReviewSettings, AiRuntimeTaskProvider, AiSettings, AiSimpleTaskProvider } from "@shared/types/ai.types";

const RUNTIME_MODEL_MAX = 512;

export function isAiRuntimeTaskProvider(value: unknown): value is AiRuntimeTaskProvider {
  return typeof value === "string" && isRuntimeProviderKind(value);
}

/** Shared by persistence and UI updates so newly supported sources survive every save path. */
export function parseAiSimpleTaskProvider(value: unknown): AiSimpleTaskProvider {
  return value === "local" || value === "cloud" || isAiRuntimeTaskProvider(value) ? value : "cloud";
}

export function parseAiMemoryReviewProvider(value: unknown): AiMemoryReviewProvider | null {
  return value === "cloud" || isAiRuntimeTaskProvider(value) ? value : null;
}

const runtimeModel = (entry: unknown): string | null => typeof entry === "string" && entry.trim() && entry.trim().length <= RUNTIME_MODEL_MAX ? entry.trim() : null;

/**
 * The saved memory review settings. Before they existed, reviews used the simple-task source, so that source carries over
 * unless it is the local model, which a review cannot use; then the Claude runtime.
 */
export function parseMemoryReviewSettings(value: unknown, simpleTaskProvider: AiSimpleTaskProvider): AiMemoryReviewSettings {
  const record = typeof value === "object" && value !== null ? value as Partial<Record<keyof AiMemoryReviewSettings, unknown>> : null;
  const saved = parseAiMemoryReviewProvider(record?.provider);
  return { provider: saved ?? (simpleTaskProvider === "local" ? "claude" : simpleTaskProvider), runtimeModel: runtimeModel(record?.runtimeModel) };
}

/** A saved runtime model id per runtime; anything else falls back to the runtime's own default (null). */
export function parseRuntimeModelByProvider(value: unknown): Partial<Record<AiRuntimeTaskProvider, string | null>> {
  const record = typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
  const result: Partial<Record<AiRuntimeTaskProvider, string | null>> = {
    codex: runtimeModel(record.codex),
    claude: runtimeModel(record.claude)
  };
  for (const [key, entry] of Object.entries(record)) {
    if (key === "codex" || key === "claude" || !isAiRuntimeTaskProvider(key)) continue;
    const parsed = runtimeModel(entry);
    if (parsed !== null || entry === null) result[key] = parsed;
  }
  return result;
}

const DEFAULT_RUNTIME_TEXT_MODEL: Readonly<{ id: string | null; label: string }> = { id: null, label: "Runtime default" };

/**
 * What a runtime's background text tasks (memory reviews, titles, routing) run on when no model is chosen. They are short
 * summaries and classifications, so Claude uses its smallest model rather than the plan's default, which can be Opus;
 * other runtimes keep their own default, as Nora knows no stable small-model alias for them.
 */
export const RUNTIME_TEXT_DEFAULT_MODEL: Readonly<Partial<Record<AiRuntimeTaskProvider, { id: string | null; label: string }>>> = {
  claude: { id: "haiku", label: "Haiku" },
  codex: DEFAULT_RUNTIME_TEXT_MODEL
};

export function runtimeTextDefaultModel(provider: AiRuntimeTaskProvider): Readonly<{ id: string | null; label: string }> {
  return RUNTIME_TEXT_DEFAULT_MODEL[provider] ?? DEFAULT_RUNTIME_TEXT_MODEL;
}

/** The model a background text task asks the runtime for; null leaves the choice to the runtime. */
export function runtimeTextModel(provider: AiRuntimeTaskProvider, chosen: string | null): string | null {
  return chosen ?? runtimeTextDefaultModel(provider).id;
}

export function canGenerateSimpleText(settings: AiSettings): boolean {
  return settings.simpleTaskProvider !== "cloud" || Object.values(settings.apiKeys).some((key) => key.trim().length > 0);
}
