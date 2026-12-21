import { modelName } from "@shared/providers/modelName";
import type { AiSettings, AiSimpleTaskProvider } from "@shared/appTypes";
import type {
  StructuredGenerationRequest,
  StructuredGenerationResult,
  TextGenerationRequest,
  TextGenerationResult,
  TextGenerators
} from "@main/types/ai/textGeneration.types";
import { runtimeTextDefaultModel } from "@shared/ai/settings";
import { generateCloudText } from "./cloudTextGeneration";
import { generateLocalText } from "./localTextGeneration";
import { generateRuntimeText } from "./runtimeTextGeneration";
import { parseStructuredOutput, StructuredOutputError, toStructuredOutputJsonSchema } from "./structuredOutput";

const generators: TextGenerators = { cloud: generateCloudText, local: generateLocalText, runtime: generateRuntimeText };

/** An explicit source never silently falls back to a different account or billing method. */
async function generateFromSource(settings: AiSettings, source: AiSimpleTaskProvider, runtimeModel: string | null,
  request: TextGenerationRequest, sources: TextGenerators): Promise<TextGenerationResult> {
  request.signal?.throwIfAborted();
  switch (source) {
    case "cloud": return sources.cloud(settings, request);
    case "local": return { text: await sources.local(settings.localLlmModelId, request), provider: "local", model: settings.localLlmModelId, usage: null };
    default: return { ...await sources.runtime(source, request, runtimeModel), provider: source };
  }
}

/**
 * Generates structured output behind one typed interface: runtimes with native schema support enforce `outputSchema`
 * and return `structuredOutput`, while other sources fall back to prompt-and-parse. Always validates with Zod.
 */
async function generateStructuredFromSource<T>(settings: AiSettings, source: AiSimpleTaskProvider, runtimeModel: string | null,
  request: StructuredGenerationRequest<T>, sources: TextGenerators): Promise<StructuredGenerationResult<T>> {
  const outputSchema = request.jsonSchema ?? toStructuredOutputJsonSchema(request.schema);
  const result = await generateFromSource(settings, source, runtimeModel, {
    system: request.system,
    user: request.user,
    signal: request.signal,
    ...(request.maxOutputTokens ? { maxOutputTokens: request.maxOutputTokens } : {}),
    outputSchema
  }, sources);
  try {
    const data = parseStructuredOutput(result, request.schema);
    return { data, provider: result.provider, model: result.model, usage: result.usage };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Structured output failed validation.";
    throw new StructuredOutputError(message, { provider: result.provider, model: result.model, usage: result.usage }, { cause: error });
  }
}

/** Commit messages, thread names and group routing: the simple-task source and, for a runtime, its chosen model. */
export function generateSimpleText(settings: AiSettings, request: TextGenerationRequest, sources: TextGenerators = generators): Promise<TextGenerationResult> {
  const source = settings.simpleTaskProvider;
  const runtimeModel = source === "local" || source === "cloud" ? null : (settings.runtimeModelByProvider[source] ?? null);
  return generateFromSource(settings, source, runtimeModel, request, sources);
}

/** Structured simple-task generation (such as direct routing), using native schema output where supported and Zod validation everywhere. */
export function generateSimpleStructured<T>(settings: AiSettings, request: StructuredGenerationRequest<T>,
  sources: TextGenerators = generators): Promise<StructuredGenerationResult<T>> {
  const source = settings.simpleTaskProvider;
  const runtimeModel = source === "local" || source === "cloud" ? null : (settings.runtimeModelByProvider[source] ?? null);
  return generateStructuredFromSource(settings, source, runtimeModel, request, sources);
}

/** Background memory reviews use their own source and model, which can never be an on-device model. */
export function generateMemoryReviewText(settings: AiSettings, request: TextGenerationRequest, sources: TextGenerators = generators): Promise<TextGenerationResult> {
  return generateFromSource(settings, settings.memoryReview.provider, settings.memoryReview.runtimeModel, request, sources);
}

/** Structured background memory review generation, using native schema output where supported and Zod validation everywhere. */
export function generateMemoryReviewStructured<T>(settings: AiSettings, request: StructuredGenerationRequest<T>,
  sources: TextGenerators = generators): Promise<StructuredGenerationResult<T>> {
  return generateStructuredFromSource(settings, settings.memoryReview.provider, settings.memoryReview.runtimeModel, request, sources);
}

/** A readable name for the simple-task source and its model, for developer views. */
export function simpleTaskModelLabel(settings: AiSettings): string {
  const source = settings.simpleTaskProvider;
  switch (source) {
    case "cloud": return "Nora cloud";
    case "local": return `On-device · ${settings.localLlmModelId}`;
    default: return `${source} · ${modelName(settings.runtimeModelByProvider[source] ?? runtimeTextDefaultModel(source).label)}`;
  }
}
