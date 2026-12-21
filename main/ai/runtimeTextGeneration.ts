import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveRuntimeTextTarget } from "@main/helpers/nativeProviderDiscovery";
import { buildProcessEnv } from "@main/processEnv";
import { generateAcpText } from "@main/providers/acp/textGeneration";
import { generateCodexText } from "@main/providers/codex/textGeneration";
import { generateClaudeText } from "@main/providers/claude/textGeneration";
import { runtimeTextModel } from "@shared/ai/settings";
import type { GeneratedText, RuntimeTextProvider, TextGenerationRequest } from "@main/types/ai/textGeneration.types";

export async function generateRuntimeText(provider: RuntimeTextProvider, request: TextGenerationRequest, model: string | null): Promise<GeneratedText> {
  const target = await resolveRuntimeTextTarget(provider);
  const fallbackLabel = provider === "codex" ? "Codex" : provider === "claude" ? "Claude" : provider;
  if (!target) throw new Error(`Install and sign in to the ${fallbackLabel} runtime, or choose another source in Settings → AI.`);
  // Never load workspace instructions, hooks or MCP configuration for a naming request.
  const cwd = await mkdtemp(join(tmpdir(), "nora-generation-"));
  try {
    const environment = { ...buildProcessEnv(process.env), ...target.env };
    const input = { executable: target.executable, cwd, environment, request, model: runtimeTextModel(provider, model) };
    if (provider === "codex") return await generateCodexText(input);
    if (provider === "claude") return await generateClaudeText(input);
    return await generateAcpText({ ...input, kind: provider, label: target.label, args: target.args });
  } catch {
    throw new Error(`${target.label} text generation failed. Check the runtime is up to date, signed in, and has available usage, or choose another source in Settings → AI.`);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
