import { z } from "zod";
import { appFileSchema, exportAppFile } from "@shared/apps/portable";
import { newBotId } from "@shared/bots/catalog";
import {
  BOT_INSTRUCTIONS_MAX,
  BOT_NAME_MAX,
  BOT_ROLE_MAX,
  botAvatarSchema,
  botCapabilitiesSchema,
  botDefinitionSchema
} from "@shared/bots/contracts";
import { botGuardrailsSchema } from "@shared/bots/guardrails";
import { connectorAvailableTo } from "@shared/connectors/access";
import { CONNECTOR_GALLERY, galleryEntryForUrl } from "@shared/connectors/gallery";
import { loopReworkError } from "@shared/loopStages";
import { MANUAL_WORKFLOW_TRIGGER, workflowTriggerSchema } from "@shared/loops/triggers";
import type { LoopTrigger } from "@shared/types/loopTrigger.types";
import { ORG_LIMITS } from "./constants";
import { orgRoleSchema } from "./roles";
import { libraryDefinitionSchema } from "./library";
import { providerKindSchema } from "@shared/providers/providerKinds";
import type { AppDefinition } from "@shared/types/apps/apps.types";
import type { AppFile } from "@shared/types/apps/portable.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { Connector, ConnectorSubject } from "@shared/types/connectors/connectors.types";
import type { LoopDefinition, SaveLoopDefinitionPayload } from "@shared/types/loop.types";
import type { LibraryDefinition } from "@shared/types/org-server/library.types";
import type {
  EncodedLibraryItem,
  InstallPortableBotInput,
  InstallPortableWorkflowInput,
  PortableBotDefinition,
  PortableWorkflowDefinition,
  PotentialSecretMatch
} from "@shared/types/org-server/libraryCodecs.types";

export const PORTABLE_BOT_FORMAT = "nora-org-bot";
export const PORTABLE_WORKFLOW_FORMAT = "nora-org-workflow";

const preferredProviderSchema = z.object({
  kind: providerKindSchema,
  model: z.string().min(1).max(200).optional(),
  reasoning: z.string().min(1).max(64).nullable().optional()
}).strict();

/**
 * Credential-free bot definition shared through an org library. Local IDs, scopes, provider instance IDs,
 * local connector IDs and account connectors are excluded so every installer runs the bot with their own setup.
 */
export const portableBotDefinitionSchema = z.object({
  format: z.literal(PORTABLE_BOT_FORMAT),
  formatVersion: z.literal(1),
  name: z.string().trim().min(1).max(BOT_NAME_MAX),
  role: z.string().trim().max(BOT_ROLE_MAX),
  instructions: z.string().trim().max(BOT_INSTRUCTIONS_MAX),
  avatar: botAvatarSchema,
  capabilities: botCapabilitiesSchema.optional(),
  guardrails: botGuardrailsSchema.optional(),
  preferredProvider: preferredProviderSchema.optional()
}).strict();

const portableWorkflowApprovalSchema = z.object({
  approver: z.object({ kind: z.literal("role"), role: orgRoleSchema }).strict(),
  expiresInHours: z.number().int().min(1).max(ORG_LIMITS.approvalMaxLifetimeHours).optional(),
  reviewFiles: z.array(z.string().trim().min(1).max(ORG_LIMITS.approvalAttachmentPathMaxLength)).max(ORG_LIMITS.approvalMaxAttachments).optional()
}).strict();

export const portableWorkflowStageSchema = z.object({
  id: z.string().trim().min(1).max(120),
  kind: z.enum(["writer", "reviewer", "approval"]),
  name: z.string().trim().min(1).max(120),
  toolId: z.string().trim().max(120),
  model: z.string().min(1).max(200).nullable(),
  instructions: z.string().trim().min(1).max(BOT_INSTRUCTIONS_MAX),
  reworkStageId: z.string().trim().min(1).max(120).nullable().optional(),
  approval: portableWorkflowApprovalSchema.nullable().optional()
}).strict();

const portableWorkflowLimitsSchema = z.object({
  maxIterations: z.number().int().min(1).max(100),
  maxDurationMs: z.number().int().positive(),
  roleTimeoutMs: z.number().int().positive(),
  maxBudgetUsd: z.number().positive().nullable().optional(),
  taskBudgetTokens: z.number().int().positive().nullable().optional()
}).strict();

/**
 * Only triggers that mean the same thing on any machine travel. `connector-poll` names a local connector id and
 * `workflow-finished` names a local workflow id, so both are reset to manual on encode. Absent on items shared before triggers existed.
 */
const [manualTriggerSchema, scheduleTriggerSchema] = workflowTriggerSchema.options;
const portableWorkflowTriggerSchema = z.discriminatedUnion("kind", [manualTriggerSchema, scheduleTriggerSchema]);

/**
 * Credential-free workflow definition shared through an org library. Workspace IDs, local provider instance IDs
 * and local bot IDs are stripped; stages remain runnable on any teammate's available providers.
 */
export const portableWorkflowDefinitionSchema = z.object({
  format: z.literal(PORTABLE_WORKFLOW_FORMAT),
  formatVersion: z.literal(1),
  name: z.string().trim().min(1).max(ORG_LIMITS.libraryNameMaxLength),
  description: z.string().trim().max(ORG_LIMITS.libraryDescriptionMaxLength),
  /** Left out when empty so items without one stay readable by older apps. */
  goalHint: z.string().trim().min(1).max(300).optional(),
  defaultGoal: z.string().trim().min(1).max(4_000).optional(),
  stages: z.array(portableWorkflowStageSchema).min(1).max(32),
  limits: portableWorkflowLimitsSchema,
  trigger: portableWorkflowTriggerSchema.optional()
}).strict().refine((value) => loopReworkError(value.stages) === null, "Invalid workflow stage rework reference");

function toJsonDefinition(value: unknown): LibraryDefinition {
  const plain: unknown = JSON.parse(JSON.stringify(value));
  return libraryDefinitionSchema.parse(plain);
}

function uniqueGalleryIdsForUrls(urls: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const url of urls) {
    const id = galleryEntryForUrl(url)?.id;
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/** Resolves a list of gallery IDs to local connector IDs when exactly one enabled matching connector exists. */
export function matchLibraryConnectorIds(
  galleryIds: readonly string[],
  connectors: readonly Connector[],
  subject?: ConnectorSubject
): string[] {
  const matched: string[] = [];
  for (const id of galleryIds) {
    if (!CONNECTOR_GALLERY.some((entry) => entry.id === id)) continue;
    const candidates = connectors.filter(
      (connector) =>
        connector.enabled &&
        galleryEntryForUrl(connector.url)?.id === id &&
        (!subject || connectorAvailableTo(connector.access, subject))
    );
    if (candidates.length === 1) matched.push(candidates[0].id);
  }
  return matched;
}

export function encodePortableBot(bot: BotDefinition, connectors: readonly Connector[]): EncodedLibraryItem {
  const connectorUrls = (bot.connectorIds ?? [])
    .map((id) => connectors.find((entry) => entry.id === id)?.url)
    .filter((url): url is string => Boolean(url));
  const portable: PortableBotDefinition = portableBotDefinitionSchema.parse({
    format: PORTABLE_BOT_FORMAT,
    formatVersion: 1,
    name: bot.name,
    role: bot.role,
    instructions: bot.instructions,
    avatar: bot.avatar,
    ...(bot.capabilities ? { capabilities: bot.capabilities } : {}),
    ...(bot.guardrails ? { guardrails: bot.guardrails } : {}),
    preferredProvider: {
      kind: bot.binding.kind,
      model: bot.binding.model,
      reasoning: bot.binding.reasoning
    }
  });
  return {
    kind: "bot",
    name: bot.name.slice(0, ORG_LIMITS.libraryNameMaxLength),
    description: bot.role.slice(0, ORG_LIMITS.libraryDescriptionMaxLength),
    requirements: { connectors: uniqueGalleryIdsForUrls(connectorUrls) },
    definition: toJsonDefinition(portable)
  };
}

export function parsePortableBot(definition: LibraryDefinition): PortableBotDefinition | null {
  const parsed = portableBotDefinitionSchema.safeParse(definition);
  return parsed.success ? parsed.data : null;
}

export function buildInstalledBotDefinition(input: InstallPortableBotInput): BotDefinition {
  const matched = input.connectorIds
    ? [...input.connectorIds]
    : matchLibraryConnectorIds(input.requirements.connectors, input.connectors, input.connectorSubject);
  return botDefinitionSchema.parse({
    id: newBotId(input.portable.name, input.takenIds),
    name: input.portable.name,
    role: input.portable.role,
    instructions: input.portable.instructions,
    ...(matched.length > 0 ? { connectorIds: matched } : {}),
    ...(input.portable.capabilities ? { capabilities: input.portable.capabilities } : {}),
    ...(input.portable.guardrails ? { guardrails: input.portable.guardrails } : {}),
    binding: input.binding,
    avatar: input.portable.avatar,
    scope: input.scope,
    revision: 1
  });
}

function portableTriggerOf(trigger: LoopTrigger): z.infer<typeof portableWorkflowTriggerSchema> {
  return trigger.kind === "manual" || trigger.kind === "schedule" ? trigger : MANUAL_WORKFLOW_TRIGGER;
}

export function encodePortableWorkflow(definition: LoopDefinition): EncodedLibraryItem {
  const portable: PortableWorkflowDefinition = portableWorkflowDefinitionSchema.parse({
    format: PORTABLE_WORKFLOW_FORMAT,
    formatVersion: 1,
    name: definition.name,
    description: definition.description,
    ...(definition.goalHint ? { goalHint: definition.goalHint } : {}),
    ...(definition.defaultGoal ? { defaultGoal: definition.defaultGoal } : {}),
    stages: definition.stages.map((stage) => ({
      id: stage.id,
      kind: stage.kind,
      name: stage.name,
      toolId: stage.kind === "approval" ? "" : stage.toolId,
      model: stage.kind === "approval" ? null : stage.model,
      instructions: stage.instructions,
      ...(stage.reworkStageId !== undefined ? { reworkStageId: stage.reworkStageId } : {}),
      ...(stage.kind === "approval" && stage.approval
        ? {
            approval: {
              // Strip user-specific IDs when sharing across orgs so installers get a valid role approver.
              approver: stage.approval.approver.kind === "role" ? stage.approval.approver : { kind: "role" as const, role: "admin" as const },
              ...(stage.approval.expiresInHours !== undefined ? { expiresInHours: stage.approval.expiresInHours } : {}),
              ...(stage.approval.reviewFiles && stage.approval.reviewFiles.length > 0 ? { reviewFiles: stage.approval.reviewFiles } : {})
            }
          }
        : {})
    })),
    trigger: portableTriggerOf(definition.trigger),
    limits: {
      maxIterations: definition.limits.maxIterations,
      maxDurationMs: definition.limits.maxDurationMs,
      roleTimeoutMs: definition.limits.roleTimeoutMs,
      ...(definition.limits.maxBudgetUsd !== undefined ? { maxBudgetUsd: definition.limits.maxBudgetUsd } : {}),
      ...(definition.limits.taskBudgetTokens !== undefined ? { taskBudgetTokens: definition.limits.taskBudgetTokens } : {})
    }
  });
  return {
    kind: "workflow",
    name: portable.name,
    description: portable.description,
    requirements: { connectors: [] },
    definition: toJsonDefinition(portable)
  };
}

export function parsePortableWorkflow(definition: LibraryDefinition): PortableWorkflowDefinition | null {
  const parsed = portableWorkflowDefinitionSchema.safeParse(definition);
  return parsed.success ? parsed.data : null;
}

export function buildInstalledWorkflowPayload(input: InstallPortableWorkflowInput): SaveLoopDefinitionPayload {
  const available = new Set(input.availableToolIds);
  return {
    projectId: input.projectId,
    definition: {
      id: input.id,
      name: input.portable.name,
      description: input.portable.description,
      ...(input.portable.goalHint ? { goalHint: input.portable.goalHint } : {}),
      ...(input.portable.defaultGoal ? { defaultGoal: input.portable.defaultGoal } : {}),
      stages: input.portable.stages.map((stage) => {
        if (stage.kind === "approval") {
          return {
            id: stage.id,
            kind: "approval" as const,
            name: stage.name,
            toolId: "",
            model: null,
            instructions: stage.instructions,
            ...(stage.reworkStageId !== undefined ? { reworkStageId: stage.reworkStageId } : {}),
            approval: stage.approval ?? { approver: { kind: "role", role: "admin" } }
          };
        }
        const keepTool = available.has(stage.toolId);
        return {
          id: stage.id,
          kind: stage.kind,
          name: stage.name,
          toolId: keepTool ? stage.toolId : input.fallbackToolId,
          model: keepTool ? stage.model : null,
          instructions: stage.instructions,
          ...(stage.reworkStageId !== undefined ? { reworkStageId: stage.reworkStageId } : {})
        };
      }),
      limits: { ...input.portable.limits },
      trigger: input.portable.trigger ?? MANUAL_WORKFLOW_TRIGGER,
      // Installing never arms a trigger; the installer turns it on after reviewing it.
      triggerEnabled: false
    }
  };
}

export function encodePortableApp(app: AppDefinition, connectors: readonly Connector[], exportedAt: string): EncodedLibraryItem {
  const file = exportAppFile(app, connectors, exportedAt);
  const urls = Object.values(file.connectors).map((entry) => entry.url).filter(Boolean);
  return {
    kind: "app",
    name: app.name.slice(0, ORG_LIMITS.libraryNameMaxLength),
    description: "",
    requirements: { connectors: uniqueGalleryIdsForUrls(urls) },
    definition: toJsonDefinition(file)
  };
}

export function parsePortableApp(definition: LibraryDefinition): AppFile | null {
  const parsed = appFileSchema.safeParse(definition);
  return parsed.success ? parsed.data : null;
}

const SECRET_PATTERNS: ReadonlyArray<{ readonly kind: string; readonly pattern: RegExp }> = [
  { kind: "private key", pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { kind: "API secret key", pattern: /\b(?:sk_(?:live|test)|rk_(?:live|test)|sk-proj-|sk-ant-)[A-Za-z0-9_-]{16,}\b/ },
  { kind: "GitHub token", pattern: /\b(?:gh[pous]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { kind: "GitLab token", pattern: /\bglpat-[A-Za-z0-9_-]{16,}\b/ },
  { kind: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{16,}\b/ },
  { kind: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "Bearer token", pattern: /\bBearer\s+[A-Za-z0-9._-]{24,}\b/ },
  { kind: "URL with embedded credentials", pattern: /https?:\/\/[^/\s:@]+:[^/\s@]+@[^\s/]+/i }
];

function scanJsonForSecrets(value: unknown, field: string, matches: PotentialSecretMatch[]): void {
  if (matches.length >= 10) return;
  if (typeof value === "string") {
    for (const rule of SECRET_PATTERNS) {
      if (rule.pattern.test(value)) {
        matches.push({ field: field || "definition", kind: rule.kind });
        if (matches.length >= 10) return;
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      scanJsonForSecrets(entry, `${field}[${index}]`, matches);
      if (matches.length >= 10) return;
    }
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [key, entry] of Object.entries(value)) {
      scanJsonForSecrets(entry, field ? `${field}.${key}` : key, matches);
      if (matches.length >= 10) return;
    }
  }
}

/**
 * Scans a portable library definition for high-confidence credential patterns before publishing,
 * helping prevent accidental secret leaks in bot instructions, workflow prompts or app configs.
 */
export function detectPotentialSecrets(definition: LibraryDefinition): PotentialSecretMatch[] {
  const matches: PotentialSecretMatch[] = [];
  scanJsonForSecrets(definition, "", matches);
  return matches;
}
