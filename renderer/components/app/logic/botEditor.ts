import { templateConnectorIds } from "@shared/bots/templateConnectors";
import type { Connector, ConnectorSubject } from "@shared/types/connectors/connectors.types";
import { botDefinitionSchema } from "@shared/bots/contracts";
import { newBotId } from "@shared/bots/catalog";
import { sameModel } from "@shared/personalization/favoriteModels";
import { localTimezone } from "@shared/bots/routines/schedule";
import type { BotBinding, BotCapabilities, BotDefinition, BotScope, BotTemplate } from "@shared/types/bots/bots.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { BotEditorDraft, BotEditorResult, MovedBotDraft } from "@/components/app/types/botEditor.types";
import { botGuardrailsDraft, guardrailsFromDraft } from "./botGuardrailsDraft";

const FIELD_LABELS: Readonly<Record<string, string>> = { name: "Name", role: "Role", instructions: "Soul (SOUL.md)", connectorIds: "Connectors", accountConnectors: "Account connectors", capabilities: "Capabilities", guardrails: "Routine guardrails", binding: "Model", fallbackBinding: "Fallback model", routineBinding: "Routine & heartbeat model", avatar: "Avatar", scope: "Where it's available" };

function modelOf(binding: BotBinding | undefined): ThreadModelDefault | null {
  return binding ? { kind: binding.kind, instanceId: binding.instanceId, model: binding.model } : null;
}

/** Reasoning and policy carry over from the previous binding while the provider is unchanged. */
function bindingFor(model: ThreadModelDefault, previous: BotBinding | undefined, permissionPolicy?: string | null): BotBinding {
  const sameProvider = !previous || (previous.kind === model.kind && previous.instanceId === model.instanceId);
  const resolvedPolicy = permissionPolicy !== undefined
    ? (sameProvider || permissionPolicy !== previous.permissionPolicy ? permissionPolicy : null)
    : (sameProvider ? previous?.permissionPolicy ?? null : null);
  return { ...model, reasoning: previous && sameProvider ? previous.reasoning : null, permissionPolicy: resolvedPolicy };
}

/** New bots start without a fallback or routine model; both runs use the primary binding. */
const NO_OPTIONAL_MODELS = { fallbackModel: null, routineModel: null } as const;

function normalizeCapabilities(capabilities: BotCapabilities | undefined): BotCapabilities | undefined {
  if (!capabilities) return undefined;
  const normalized: BotCapabilities = {
    ...(capabilities.defaultAccess && capabilities.defaultAccess !== "write" ? { defaultAccess: capabilities.defaultAccess } : {}),
    ...(capabilities.allowedTools?.length ? { allowedTools: capabilities.allowedTools } : {}),
    ...(capabilities.disallowedTools?.length ? { disallowedTools: capabilities.disallowedTools } : {}),
    ...(capabilities.canManageRoutines === false ? { canManageRoutines: false } : {})
  };
  return Object.keys(normalized).length ? normalized : undefined;
}

export function newBotEditorDraft(scope: BotScope, model: ThreadModelDefault | null, seed: number): BotEditorDraft {
  return { name: "", role: "", instructions: "", connectorIds: [], accountConnectors: [], capabilities: {}, permissionPolicy: null, seedBootstrap: true, model, ...NO_OPTIONAL_MODELS,
    guardrails: botGuardrailsDraft(undefined, localTimezone()), avatar: { seed }, scope };
}

/** A new bot prefilled from a template; the template's face is pinned, the seed still varies for future rerolls. */
export function templateEditorDraft(template: BotTemplate, scope: BotScope, model: ThreadModelDefault | null, seed: number, connectors: readonly Connector[] = [], subject?: ConnectorSubject): BotEditorDraft {
  return { name: template.name, role: template.role, instructions: template.instructions, connectorIds: templateConnectorIds(template, connectors, subject), accountConnectors: [], capabilities: {}, permissionPolicy: null, seedBootstrap: true, model, ...NO_OPTIONAL_MODELS,
    guardrails: botGuardrailsDraft(undefined, localTimezone()), scope, avatar: { seed, ...template.avatar } };
}

/**
 * An unfinished new bot after its device changed. Connectors and workspaces belong to the old device, so they are
 * cleared; a model the user chose is kept where the new device has its provider, and otherwise that device suggests one.
 */
export function movedBotEditorDraft({ draft, suggestedModel }: MovedBotDraft, { providers, personalization }: Pick<NativeBoot, "providers" | "personalization">): BotEditorDraft {
  const available = (model: ThreadModelDefault | null): ThreadModelDefault | null =>
    model && providers.some(({ kind, instanceId }) => kind === model.kind && instanceId === model.instanceId) ? model : null;
  const chosen = draft.model && suggestedModel && sameModel(draft.model, suggestedModel) ? null : available(draft.model);
  return { ...draft, connectorIds: [], accountConnectors: [], scope: { kind: "global" },
    model: chosen ?? personalization.threadModel ?? null, permissionPolicy: chosen ? draft.permissionPolicy : null,
    fallbackModel: available(draft.fallbackModel), routineModel: available(draft.routineModel) };
}

export function botEditorDraft(bot: BotDefinition): BotEditorDraft {
  // Omitted connectorIds on older bots meant "all"; runtime now treats omit as none, so the editor shows an empty selection.
  return { name: bot.name, role: bot.role, instructions: bot.instructions, connectorIds: bot.connectorIds ?? [], accountConnectors: [...(bot.accountConnectors ?? [])], capabilities: bot.capabilities ? { ...bot.capabilities } : {}, permissionPolicy: bot.binding.permissionPolicy ?? null, seedBootstrap: false, avatar: bot.avatar, scope: bot.scope,
    model: modelOf(bot.binding), fallbackModel: modelOf(bot.fallbackBinding), routineModel: modelOf(bot.routineBinding),
    guardrails: botGuardrailsDraft(bot.guardrails, localTimezone()) };
}

/** Builds the definition to save; the main process assigns the revision. Cleared optional models and default guardrails are omitted. */
export function botFromEditorDraft(draft: BotEditorDraft, existing: BotDefinition | null, takenIds: ReadonlySet<string>): BotEditorResult {
  if (!draft.name.trim()) return { ok: false, message: "Give your bot a name." };
  if (!draft.model) return { ok: false, message: "Choose a provider and model for this bot." };
  const guardrails = guardrailsFromDraft(draft.guardrails);
  if (!guardrails.ok) return { ok: false, message: `Routine guardrails: ${Object.values(guardrails.errors)[0] ?? "Check the highlighted fields."}` };
  const capabilities = normalizeCapabilities(draft.capabilities);
  const parsed = botDefinitionSchema.safeParse({
    id: existing?.id ?? newBotId(draft.name, takenIds), name: draft.name, role: draft.role, instructions: draft.instructions,
    connectorIds: draft.connectorIds ?? [],
    ...(draft.accountConnectors.length ? { accountConnectors: draft.accountConnectors } : {}),
    ...(capabilities ? { capabilities } : {}),
    ...(guardrails.guardrails ? { guardrails: guardrails.guardrails } : {}),
    binding: bindingFor(draft.model, existing?.binding, draft.permissionPolicy),
    ...(draft.fallbackModel ? { fallbackBinding: bindingFor(draft.fallbackModel, existing?.fallbackBinding) } : {}),
    ...(draft.routineModel ? { routineBinding: bindingFor(draft.routineModel, existing?.routineBinding) } : {}),
    avatar: draft.avatar, scope: draft.scope, revision: existing?.revision ?? 1
  });
  if (parsed.success) return { ok: true, bot: parsed.data };
  const issue = parsed.error.issues[0];
  const field = typeof issue.path[0] === "string" ? FIELD_LABELS[issue.path[0]] ?? issue.path[0] : "Bot";
  return { ok: false, message: `${field}: ${issue.message}` };
}
