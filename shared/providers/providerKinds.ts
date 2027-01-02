import { z } from "zod";

/** Providers with a dedicated native runtime adapter (Claude Agent SDK, Codex app-server). */
export const NATIVE_PROVIDER_KINDS = ["claude", "codex"] as const;

/**
 * Providers driven through the Agent Client Protocol. Kinds are agent catalog ids so icons, labels and
 * detection come from the catalog; launch specs live with the ACP adapter.
 */
export const ACP_PROVIDER_KINDS = [
  "pi", "cursor", "goose", "qwen", "opencode", "antigravity", "grok", "copilot",
  "cline", "amp", "kilo", "kiro", "aug", "autohand", "droid", "kimi", "mistral-vibe"
] as const;

/** Nora's own coordinator: group chats run on it, delegating each reply to a member bot's thread. Never discovered or offered as a model. */
export const NORA_PROVIDER_KIND = "nora";
/** Every installed runtime provider Nora can execute (native + ACP), excluding Nora's internal coordinator. */
export const RUNTIME_PROVIDER_KINDS = [...NATIVE_PROVIDER_KINDS, ...ACP_PROVIDER_KINDS] as const;
/** Every runtime provider Nora can drive. Widening is backward compatible with stored conversations; narrowing is not. */
export const PROVIDER_KINDS = [...RUNTIME_PROVIDER_KINDS, NORA_PROVIDER_KIND] as const;
/** The instance a provider's own installation runs as, beside any extra profiles of it. */
export const DEFAULT_PROVIDER_INSTANCE = "local";
export const providerKindSchema = z.enum(PROVIDER_KINDS);

const acpKinds: ReadonlySet<string> = new Set(ACP_PROVIDER_KINDS);
export function isAcpProviderKind(kind: string): kind is (typeof ACP_PROVIDER_KINDS)[number] {
  return acpKinds.has(kind);
}

const runtimeKinds: ReadonlySet<string> = new Set(RUNTIME_PROVIDER_KINDS);
export function isRuntimeProviderKind(kind: string): kind is (typeof RUNTIME_PROVIDER_KINDS)[number] {
  return runtimeKinds.has(kind);
}

const providerKinds: ReadonlySet<string> = new Set(PROVIDER_KINDS);
export function isProviderKind(kind: string): kind is (typeof PROVIDER_KINDS)[number] {
  return providerKinds.has(kind);
}
