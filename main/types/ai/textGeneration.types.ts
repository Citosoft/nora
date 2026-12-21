import type { z } from "zod";
import type { AiGenerationSource, AiRuntimeTaskProvider, AiSettings } from "@shared/appTypes";
import type { AcpProviderKind } from "@shared/types/provider/providerKind.types";

export type JsonSchemaObject = Record<string, unknown>;

export interface TextGenerationRequest {
  signal?: AbortSignal;
  maxOutputTokens?: number;
  system: string;
  user: string;
  /** Optional JSON Schema for native structured output; providers that support it enforce the schema and may populate `structuredOutput`. */
  outputSchema?: JsonSchemaObject;
}
/** Tokens one generation used, as its source reports them (input includes cached tokens); an estimate, not a bill. */
export interface TextGenerationUsage { inputTokens: number; outputTokens: number; }
export interface TextGenerationResult {
  text: string;
  /** Parsed structured value returned natively by a runtime when `outputSchema` was provided. */
  structuredOutput?: unknown;
  provider: AiGenerationSource;
  /** The model that answered, or null when a runtime used its own default and did not say which. */
  model: string | null;
  /** Null when the source does not report usage, such as a local model. */
  usage: TextGenerationUsage | null;
}
/** What a source returns before the caller names the source: the text, optional native structured output, the model that answered (null when unknown) and its usage. */
export interface GeneratedText { text: string; structuredOutput?: unknown; model: string | null; usage: TextGenerationUsage | null; }
export interface StructuredGenerationRequest<T> extends Omit<TextGenerationRequest, "outputSchema"> {
  schema: z.ZodType<T>;
  /** Optional JSON Schema override when the strict wire schema sent to native runtimes differs from the validation schema. */
  jsonSchema?: JsonSchemaObject;
}
export interface StructuredGenerationResult<T> {
  data: T;
  provider: AiGenerationSource;
  model: string | null;
  usage: TextGenerationUsage | null;
}
export interface StructuredOutputFailureMetadata {
  provider: AiGenerationSource;
  model: string | null;
  usage: TextGenerationUsage | null;
}
export type RuntimeTextProvider = AiRuntimeTaskProvider;
export interface TextGenerators {
  cloud(settings: AiSettings, request: TextGenerationRequest): Promise<TextGenerationResult>;
  local(model: AiSettings["localLlmModelId"], request: TextGenerationRequest): Promise<string>;
  /** `model` null uses the runtime's own default model. */
  runtime(provider: RuntimeTextProvider, request: TextGenerationRequest, model: string | null): Promise<GeneratedText>;
}
export interface RuntimeTextInput {
  executable: string;
  cwd: string;
  environment: NodeJS.ProcessEnv;
  request: TextGenerationRequest;
  /** Null keeps the runtime's default model. */
  model: string | null;
}
export interface AcpRuntimeTextInput extends RuntimeTextInput {
  kind: AcpProviderKind;
  label: string;
  args: readonly string[];
}
export interface RuntimeTextTarget {
  executable: string;
  label: string;
  args: readonly string[];
  env?: Readonly<Record<string, string>>;
}
