import { botAccountConnectorsSchema, botConnectorIdsSchema } from "./connectorSelection";
import { botBindingSchema, botCapabilitiesSchema, botDefinitionSchema, botIdSchema } from "./contracts";
import { botGuardrailsSchema } from "./guardrails";
import type { BotCapabilities, BotDefinition } from "@shared/types/bots/bots.types";
import { z } from "zod";
import type { BotFileField, BotFileJsonField, BotFileParse } from "@shared/types/bots/botFile.types";

/** Shared workspace bots live at `.nora/bots/<id>.md` (single-file) or `.nora/bots/<id>/` (directory with `bot.json` + `SOUL.md`). */
export const SHARED_BOT_DIRECTORY = ".nora/bots";
export const SHARED_BOT_EXTENSION = ".md";
export const SHARED_BOT_MAX_BYTES = 128 * 1024;
export const SHARED_BOT_CONFIG_FILE = "bot.json";

const FIELDS: readonly BotFileField[] = [
  "connectors", "account-connectors", "default-access", "allowed-tools", "disallowed-tools", "manage-routines",
  "fallback-binding", "routine-binding", "guardrails",
  "name", "role", "provider", "instance", "model", "reasoning", "permission", "shape", "palette", "eyes", "seed", "revision"
];
const isField = (key: string): key is BotFileField => (FIELDS as readonly string[]).includes(key);
const toolArraySchema = z.array(z.string().trim().min(1).max(64)).max(50).refine((items) => new Set(items).size === items.length);

/** A front-matter field holding a JSON array; absent fields stay absent so the bot keeps its default. */
function parseJsonField<T>(fields: ReadonlyMap<BotFileField, string>, key: BotFileField, schema: z.ZodType<T>, noun: string): BotFileJsonField<T> {
  if (!fields.has(key)) return { kind: "absent" };
  try {
    const parsed = schema.safeParse(JSON.parse(fields.get(key) ?? ""));
    return parsed.success ? { kind: "value", value: parsed.data } : { kind: "invalid", message: `${key}: Enter a JSON array of unique ${noun}` };
  } catch { return { kind: "invalid", message: `${key}: Enter a JSON array of ${noun}` }; }
}

export function sharedBotFileName(botId: string): string { return `${botIdSchema.parse(botId)}${SHARED_BOT_EXTENSION}`; }

export function parseSharedBotFile(fileName: string, text: string, workspaceId: string): BotFileParse {
  if (!fileName.endsWith(SHARED_BOT_EXTENSION)) return { ok: false, message: "Bot files must end in .md" };
  const id = botIdSchema.safeParse(fileName.slice(0, -SHARED_BOT_EXTENSION.length));
  if (!id.success) return { ok: false, message: "Bot file names must be lowercase words joined by hyphens" };
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  if (lines[0] !== "---") return { ok: false, message: "Bot files must start with a --- front matter block" };
  const end = lines.indexOf("---", 1);
  if (end < 0) return { ok: false, message: "The front matter block is not closed with ---" };
  const fields = new Map<BotFileField, string>();
  for (const [index, line] of lines.slice(1, end).entries()) {
    if (!line.trim()) continue;
    const match = /^([a-z]+(?:-[a-z]+)*):\s?(.*)$/.exec(line);
    if (!match) return { ok: false, message: `Line ${index + 2} is not a "key: value" pair` };
    const [, key, value] = match;
    if (!isField(key)) return { ok: false, message: `Unknown field "${key}" on line ${index + 2}` };
    if (fields.has(key)) return { ok: false, message: `"${key}" appears more than once` };
    fields.set(key, value.trim());
  }
  const field = (key: BotFileField): string | undefined => fields.get(key) || undefined;
  const integer = (key: BotFileField, fallback: number): number => {
    const value = field(key);
    return value === undefined ? fallback : /^\d+$/.test(value) ? Number(value) : Number.NaN;
  };
  const connectorIds = parseJsonField(fields, "connectors", botConnectorIdsSchema, "connector IDs");
  if (connectorIds.kind === "invalid") return { ok: false, message: connectorIds.message };
  const accountConnectors = parseJsonField(fields, "account-connectors", botAccountConnectorsSchema, "account connector names");
  if (accountConnectors.kind === "invalid") return { ok: false, message: accountConnectors.message };
  const allowedTools = parseJsonField(fields, "allowed-tools", toolArraySchema, "tool names");
  if (allowedTools.kind === "invalid") return { ok: false, message: allowedTools.message };
  const disallowedTools = parseJsonField(fields, "disallowed-tools", toolArraySchema, "tool names");
  if (disallowedTools.kind === "invalid") return { ok: false, message: disallowedTools.message };
  const fallbackBinding = parseJsonField(fields, "fallback-binding", botBindingSchema, "fallback binding object");
  if (fallbackBinding.kind === "invalid") return { ok: false, message: fallbackBinding.message };
  const routineBinding = parseJsonField(fields, "routine-binding", botBindingSchema, "routine binding object");
  if (routineBinding.kind === "invalid") return { ok: false, message: routineBinding.message };
  const guardrails = parseJsonField(fields, "guardrails", botGuardrailsSchema, "guardrails object");
  if (guardrails.kind === "invalid") return { ok: false, message: guardrails.message };
  const defaultAccessRaw = field("default-access");
  const manageRoutinesRaw = field("manage-routines");
  if (manageRoutinesRaw !== undefined && manageRoutinesRaw !== "true" && manageRoutinesRaw !== "false") {
    return { ok: false, message: "manage-routines: Enter true or false" };
  }
  const capabilitiesInput: Record<string, unknown> = {
    ...(defaultAccessRaw !== undefined ? { defaultAccess: defaultAccessRaw } : {}),
    ...(allowedTools.kind === "value" ? { allowedTools: allowedTools.value } : {}),
    ...(disallowedTools.kind === "value" ? { disallowedTools: disallowedTools.value } : {}),
    ...(manageRoutinesRaw !== undefined ? { canManageRoutines: manageRoutinesRaw === "true" } : {})
  };
  const capabilities: BotCapabilities | undefined = Object.keys(capabilitiesInput).length
    ? (() => {
      const checked = botCapabilitiesSchema.safeParse(capabilitiesInput);
      return checked.success ? checked.data : undefined;
    })()
    : undefined;
  if (Object.keys(capabilitiesInput).length && !capabilities) {
    const issue = botCapabilitiesSchema.safeParse(capabilitiesInput);
    const detail = !issue.success ? issue.error.issues[0]?.message ?? "invalid capabilities" : "invalid capabilities";
    return { ok: false, message: `capabilities: ${detail}` };
  }
  const parsed = botDefinitionSchema.safeParse({
    ...(connectorIds.kind === "value" ? { connectorIds: connectorIds.value } : {}),
    ...(accountConnectors.kind === "value" ? { accountConnectors: accountConnectors.value } : {}),
    ...(capabilities ? { capabilities } : {}),
    ...(guardrails.kind === "value" ? { guardrails: guardrails.value } : {}),
    ...(fallbackBinding.kind === "value" ? { fallbackBinding: fallbackBinding.value } : {}),
    ...(routineBinding.kind === "value" ? { routineBinding: routineBinding.value } : {}),
    id: id.data, name: fields.get("name") ?? "", role: fields.get("role") ?? "",
    instructions: lines.slice(end + 1).join("\n").trim(),
    binding: { kind: field("provider"), instanceId: field("instance") ?? field("provider"), model: field("model"),
      reasoning: field("reasoning") ?? null, permissionPolicy: field("permission") ?? null },
    avatar: { seed: integer("seed", 0),
      ...(field("shape") ? { shape: field("shape") } : {}), ...(field("palette") ? { palette: field("palette") } : {}), ...(field("eyes") ? { eyes: field("eyes") } : {}) },
    scope: { kind: "workspace", workspaceId, storage: "shared" },
    revision: integer("revision", 1)
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: `${issue.path.join(".") || "bot"}: ${issue.message}` };
  }
  return { ok: true, bot: parsed.data };
}

/** Parses a directory-backed shared bot (`.nora/bots/<id>/bot.json` + `SOUL.md`). */
export function parseSharedBotDirectory(folderName: string, configJson: string, soulMarkdown: string, workspaceId: string): BotFileParse {
  const id = botIdSchema.safeParse(folderName);
  if (!id.success) return { ok: false, message: "Bot folder names must be lowercase words joined by hyphens" };
  let raw: unknown;
  try { raw = JSON.parse(configJson); } catch { return { ok: false, message: `${SHARED_BOT_CONFIG_FILE} must contain valid JSON` }; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, message: `${SHARED_BOT_CONFIG_FILE} must be a JSON object` };
  const record = raw as Record<string, unknown>;
  const bindingRaw = record.binding && typeof record.binding === "object" && !Array.isArray(record.binding) ? record.binding as Record<string, unknown> : {};
  const parsed = botDefinitionSchema.safeParse({
    id: id.data,
    name: record.name ?? "",
    role: record.role ?? "",
    instructions: soulMarkdown.trim(),
    ...(record.connectorIds !== undefined ? { connectorIds: record.connectorIds } : {}),
    ...(record.accountConnectors !== undefined ? { accountConnectors: record.accountConnectors } : {}),
    ...(record.capabilities !== undefined ? { capabilities: record.capabilities } : {}),
    ...(record.guardrails !== undefined ? { guardrails: record.guardrails } : {}),
    ...(record.fallbackBinding !== undefined ? { fallbackBinding: record.fallbackBinding } : {}),
    ...(record.routineBinding !== undefined ? { routineBinding: record.routineBinding } : {}),
    binding: {
      kind: bindingRaw.kind,
      instanceId: bindingRaw.instanceId ?? bindingRaw.kind,
      model: bindingRaw.model,
      reasoning: bindingRaw.reasoning ?? null,
      permissionPolicy: bindingRaw.permissionPolicy ?? null
    },
    avatar: record.avatar ?? { seed: 0 },
    scope: { kind: "workspace", workspaceId, storage: "shared" },
    revision: typeof record.revision === "number" ? record.revision : 1
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: `${issue.path.join(".") || "bot"}: ${issue.message}` };
  }
  return { ok: true, bot: parsed.data };
}

export function serializeSharedBotDirectoryConfig(bot: BotDefinition): string {
  return `${JSON.stringify({
    name: bot.name,
    role: bot.role,
    binding: bot.binding,
    avatar: bot.avatar,
    revision: bot.revision,
    ...(bot.connectorIds !== undefined ? { connectorIds: bot.connectorIds } : {}),
    ...(bot.accountConnectors !== undefined ? { accountConnectors: bot.accountConnectors } : {}),
    ...(bot.capabilities !== undefined ? { capabilities: bot.capabilities } : {}),
    ...(bot.guardrails !== undefined ? { guardrails: bot.guardrails } : {}),
    ...(bot.fallbackBinding !== undefined ? { fallbackBinding: bot.fallbackBinding } : {}),
    ...(bot.routineBinding !== undefined ? { routineBinding: bot.routineBinding } : {})
  }, null, 2)}\n`;
}

export function serializeSharedBotFile(bot: BotDefinition): string {
  const line = (key: BotFileField, value: string | number | boolean | null | undefined): string[] =>
    value === null || value === undefined || value === "" ? [] : [`${key}: ${String(value).replace(/[\r\n]+/g, " ")}`];
  return ["---",
    ...line("name", bot.name), ...line("role", bot.role),
    ...line("provider", bot.binding.kind), ...(bot.binding.instanceId !== bot.binding.kind ? line("instance", bot.binding.instanceId) : []),
    ...line("model", bot.binding.model), ...line("reasoning", bot.binding.reasoning), ...line("permission", bot.binding.permissionPolicy),
    ...line("shape", bot.avatar.shape), ...line("palette", bot.avatar.palette), ...line("eyes", bot.avatar.eyes), ...line("seed", bot.avatar.seed),
    ...line("revision", bot.revision),
    ...(bot.connectorIds !== undefined ? line("connectors", JSON.stringify(bot.connectorIds)) : []),
    ...(bot.accountConnectors !== undefined ? line("account-connectors", JSON.stringify(bot.accountConnectors)) : []),
    ...(bot.capabilities?.defaultAccess !== undefined ? line("default-access", bot.capabilities.defaultAccess) : []),
    ...(bot.capabilities?.allowedTools !== undefined ? line("allowed-tools", JSON.stringify(bot.capabilities.allowedTools)) : []),
    ...(bot.capabilities?.disallowedTools !== undefined ? line("disallowed-tools", JSON.stringify(bot.capabilities.disallowedTools)) : []),
    ...(bot.capabilities?.canManageRoutines !== undefined ? line("manage-routines", bot.capabilities.canManageRoutines) : []),
    ...(bot.fallbackBinding !== undefined ? line("fallback-binding", JSON.stringify(bot.fallbackBinding)) : []),
    ...(bot.routineBinding !== undefined ? line("routine-binding", JSON.stringify(bot.routineBinding)) : []),
    ...(bot.guardrails !== undefined ? line("guardrails", JSON.stringify(bot.guardrails)) : []),
    "---", "", bot.instructions, ""].join("\n");
}
