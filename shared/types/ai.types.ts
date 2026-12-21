import type { TriageLimits } from "./focus/home.types";
import type { LocalLlmModelId } from "./localAi.types";
import type { RuntimeProviderKind } from "./provider/providerKind.types";

export type { LocalAiModelStatus, LocalAiRuntimeStatus, LocalLlmModelId } from "./localAi.types";

/** The simple-task sources that run through an installed, signed-in runtime (native or ACP). */
export type AiRuntimeTaskProvider = RuntimeProviderKind;
export type AiSimpleTaskProvider = "cloud" | "local" | AiRuntimeTaskProvider;

export type AiProvider = "openai" | "google" | "anthropic";

export type AiGenerationSource = AiProvider | "local" | AiRuntimeTaskProvider;

export interface AiApiKeys {
  openai: string;
  google: string;
  anthropic: string;
}

export interface AiSettings {
  preferredProvider: AiProvider;
  apiKeys: AiApiKeys;
  modelByProvider: Record<AiProvider, string>;
  homeMailSources: Record<string, boolean>;
  homeTriageEnabled: boolean;
  homeTriageLimits: TriageLimits;
  simpleTaskProvider: AiSimpleTaskProvider;
  localLlmModelId: LocalLlmModelId;
  /** The model each runtime uses for simple tasks; null keeps the runtime's own default. */
  runtimeModelByProvider: Partial<Record<AiRuntimeTaskProvider, string | null>>;
  /** Background memory reviews have their own source and model, separate from simple tasks. */
  memoryReview: AiMemoryReviewSettings;
}

/** Sources that can hold a memory review: on-device models are too small for its prompt, so they are not offered. */
export type AiMemoryReviewProvider = Exclude<AiSimpleTaskProvider, "local">;
export interface AiMemoryReviewSettings {
  provider: AiMemoryReviewProvider;
  /** For a runtime source, its model; null keeps the runtime's own default. Cloud uses the API key and model settings. */
  runtimeModel: string | null;
}

/** Only changed background AI preferences are merged into the latest settings. */
export type AiSimpleTaskSettings = Partial<Pick<AiSettings, "homeMailSources" | "homeTriageEnabled" | "homeTriageLimits" | "simpleTaskProvider" | "localLlmModelId" | "runtimeModelByProvider" | "memoryReview">>;

export interface GenerateCommitMessagePayload {
  paths?: string[];
}

export interface GenerateCommitMessageResult {
  message: string;
  provider: AiGenerationSource;
}

export interface ListAiModelsPayload {
  provider: AiProvider;
  apiKey: string;
}

/** One model returned from a provider catalog; `releasedAtMs` when the API exposes it. */
export interface AiModelCatalogEntry {
  id: string;
  releasedAtMs?: number;
}

export interface ListAiModelsResult {
  provider: AiProvider;
  models: AiModelCatalogEntry[];
}
