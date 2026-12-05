import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import { botConnectorIdsSchema } from "@shared/bots/connectorSelection";
import { BOT_AVATAR_EYES, BOT_AVATAR_PALETTES, BOT_AVATAR_SHAPES, BOT_INSTRUCTIONS_MAX, BOT_NAME_MAX, BOT_ROLE_MAX, botIdSchema } from "@shared/bots/contracts";
import { botGuardrailsSchema } from "@shared/bots/guardrails";
import type { BotDefinition, BotScope } from "@shared/types/bots/bots.types";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { runTool } from "./result";

const availability = (scope: BotScope): string =>
  scope.kind === "global" ? "everywhere" : scope.storage === "shared" ? "in this workspace, shared in .nora/bots" : "in this workspace, private";
const model = {
  provider: z.string().min(1).optional().describe("Provider kind or instance from list_models, e.g. claude or codex"),
  model: z.string().min(1).optional().describe("Model id from list_models for that provider")
};
const modelChoice = z.object(model).strict();
const runtime = {
  fallback_model: modelChoice.nullable().optional()
    .describe("Provider and/or model to use automatically when the primary one is unavailable; null removes it"),
  routine_model: modelChoice.nullable().optional()
    .describe("Lighter provider and/or model for scheduled routines and heartbeats; null removes it"),
  guardrails: botGuardrailsSchema.nullable().optional()
    .describe("Routine guardrails: quietHours {enabled,start,end (HH:MM),timezone,policy skip|defer}, autoPauseAfterFailures (default 3, 0 off), "
      + "maxRunsPerDay, maxBudgetUsd (per-run USD cap), taskBudgetTokens; replaces the current guardrails when passed, null removes them")
};
const avatar = { shape: z.enum(BOT_AVATAR_SHAPES).optional(), colour: z.enum(BOT_AVATAR_PALETTES).optional(), eyes: z.enum(BOT_AVATAR_EYES).optional() };
const connectorsSummary = (connectorIds: readonly string[] | undefined): string =>
  connectorIds?.length ? `; ${connectorIds.length} ${connectorIds.length === 1 ? "connector" : "connectors"}` : "";
const modelsSummary = (bot: Pick<BotDefinition, "binding" | "fallbackBinding" | "routineBinding">): string =>
  `${bot.binding.kind} / ${bot.binding.model}`
  + (bot.fallbackBinding ? ` (falls back to ${bot.fallbackBinding.kind} / ${bot.fallbackBinding.model})` : "")
  + (bot.routineBinding ? `, routines on ${bot.routineBinding.kind} / ${bot.routineBinding.model}` : "");
const toRuntimeInput = (input: { fallback_model?: z.infer<typeof modelChoice> | null; routine_model?: z.infer<typeof modelChoice> | null;
  guardrails?: z.infer<typeof botGuardrailsSchema> | null }) => ({
  ...(input.fallback_model !== undefined ? { fallbackModel: input.fallback_model } : {}),
  ...(input.routine_model !== undefined ? { routineModel: input.routine_model } : {}),
  ...(input.guardrails !== undefined ? { guardrails: input.guardrails } : {})
});

export function registerBotTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("create_bot", { ...NORA_TOOLS.create_bot,
    inputSchema: {
      name: z.string().trim().min(1).max(BOT_NAME_MAX).describe("Short display name, e.g. Ada"),
      role: z.string().trim().max(BOT_ROLE_MAX).optional().describe("One-line purpose shown under the name, e.g. Release manager"),
      instructions: z.string().trim().max(BOT_INSTRUCTIONS_MAX).optional().describe("Standing instructions the bot follows in every thread"),
      availability: z.enum(["everywhere", "workspace"]).optional().describe("everywhere (default) or only this thread's workspace"),
      sharing: z.enum(["private", "shared"]).optional().describe("For workspace bots: private to this user (default) or shared as a .nora/bots file in the repository"),
      connector_ids: botConnectorIdsSchema.optional().describe("Connector UUIDs this bot may use in its threads and routines (opt-in; omit for none)"),
      ...model, ...runtime, ...avatar
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }, (input) => runTool(async () => {
    const { connector_ids: connectorIds, fallback_model: _fallback, routine_model: _routine, guardrails: _guardrails, ...rest } = input;
    const bot = await deps.bots.create({ ...rest, ...toRuntimeInput(input), ...(connectorIds !== undefined ? { connectorIds } : {}) }, context);
    return `Created ${bot.name} (id ${bot.id}), available ${availability(bot.scope)}, using ${modelsSummary(bot)}${connectorsSummary(bot.connectorIds)}. `
      + "It now appears in the Bots sidebar, where the user can message it; they can edit it in Settings → Bots.";
  }));
  server.registerTool("update_bot", { ...NORA_TOOLS.update_bot,
    inputSchema: {
      id: botIdSchema.describe("The bot's id from list_bots"),
      name: z.string().trim().min(1).max(BOT_NAME_MAX).optional(),
      role: z.string().trim().max(BOT_ROLE_MAX).optional(),
      instructions: z.string().trim().max(BOT_INSTRUCTIONS_MAX).optional().describe("Replaces the bot's instructions entirely"),
      connector_ids: botConnectorIdsSchema.optional().describe("Replaces the bot's enabled connector UUIDs when passed"),
      ...model, ...runtime, ...avatar
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }, (input) => runTool(async () => {
    const { connector_ids: connectorIds, fallback_model: _fallback, routine_model: _routine, guardrails: _guardrails, ...rest } = input;
    const bot = await deps.bots.update({ ...rest, ...toRuntimeInput(input), ...(connectorIds !== undefined ? { connectorIds } : {}) }, context);
    return `Updated ${bot.name} (id ${bot.id}), now revision ${bot.revision}, using ${modelsSummary(bot)}${connectorsSummary(bot.connectorIds)}. New threads with it use these changes.`;
  }));
}

/** Offered to every thread with Nora's tools, so callers can find who to ask. */
export function registerBotListTool(server: McpServer, context: NoraToolContext, deps: NoraToolDeps): void {
  server.registerTool("list_bots", { ...NORA_TOOLS.list_bots, annotations: { readOnlyHint: true, openWorldHint: false } }, () => runTool(() => {
    const bots = deps.bots.list(context);
    if (!bots.length) return "There are no bots yet.";
    return bots.map(({ bot }) => `- ${bot.name} (id ${bot.id})${bot.role ? ` — ${bot.role}` : ""}; ${modelsSummary(bot)}; available ${availability(bot.scope)}${connectorsSummary(bot.connectorIds)}`).join("\n");
  }));
}
