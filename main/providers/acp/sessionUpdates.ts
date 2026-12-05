import type { AgentCapabilities, AvailableCommand, CompactionSummaryChunk, CompactionUpdate, ConfigOptionUpdate, CurrentModeUpdate, SessionConfigOption, UsageUpdate } from "@agentclientprotocol/sdk";
import type { AcpAvailableCommand, AcpCompactionState, AcpControlDelta, AcpControlSnapshot } from "@main/types/execution/acp.types";
import type { ContextReading } from "@shared/types/conversation/contracts.types";
import { acpContentBlockText } from "./normalize";

const COMPACTION_SUMMARY_MAX_CHARS = 500;
const ACP_TITLE_MAX_CHARS = 60;

type SelectConfigOption = Extract<SessionConfigOption, { type: "select" }>;

/** Maps an ACP `usage_update` payload into Nora's `ContextReading`; returns null for invalid dimensions. */
export function acpContextReading(update: UsageUpdate): ContextReading | null {
  if (!Number.isFinite(update.used) || !Number.isFinite(update.size)) return null;
  const windowTokens = Math.round(update.size);
  const usedTokens = Math.max(0, Math.round(update.used));
  if (windowTokens <= 0) return null;
  return { usedTokens, windowTokens, inputTokens: usedTokens, cachedInputTokens: 0, outputTokens: 0 };
}

/** Derives a permission-policy control delta from `current_mode_update`, or null when unchanged. */
export function acpModeControlDelta(update: CurrentModeUpdate, current: AcpControlSnapshot): AcpControlDelta | null {
  const modeId = update.currentModeId.trim();
  if (!modeId || modeId === current.permissionPolicy) return null;
  return { permissionPolicy: modeId };
}

function findSelectConfig(options: readonly SessionConfigOption[], category: string): SelectConfigOption | undefined {
  return options.find((option): option is SelectConfigOption => option.type === "select" && option.category === category);
}

/** Derives changed model, reasoning, or permission-policy selections from `config_option_update`. */
export function acpConfigOptionControlDelta(update: ConfigOptionUpdate, current: AcpControlSnapshot): AcpControlDelta | null {
  const delta: AcpControlDelta = {};
  const model = findSelectConfig(update.configOptions, "model")?.currentValue.trim();
  if (model && model !== current.model) delta.model = model;
  const thought = findSelectConfig(update.configOptions, "thought_level")?.currentValue.trim();
  if (thought && thought !== current.reasoning) delta.reasoning = thought;
  const mode = findSelectConfig(update.configOptions, "mode")?.currentValue.trim();
  if (mode && mode !== current.permissionPolicy) delta.permissionPolicy = mode;
  return Object.keys(delta).length > 0 ? delta : null;
}

/** Normalizes an ACP session title (trimming and bounding length); returns null when empty. */
export function normalizeAcpTitle(title: string | null | undefined): string | null {
  if (typeof title !== "string") return null;
  const trimmed = title.trim().slice(0, ACP_TITLE_MAX_CHARS);
  return trimmed.length > 0 ? trimmed : null;
}

/** Checks whether the agent advertises `session/set_title` in `agentCapabilities.sessionCapabilities`. */
export function supportsAcpSetTitle(capabilities: AgentCapabilities | null | undefined): boolean {
  const sessionCaps = capabilities?.sessionCapabilities;
  if (!sessionCaps || typeof sessionCaps !== "object" || !("setTitle" in sessionCaps)) return false;
  const value = (sessionCaps as { setTitle?: unknown }).setTitle;
  return value !== null && value !== undefined && value !== false;
}

/** Checks whether the agent advertises `session/fork` in `agentCapabilities.sessionCapabilities`. */
export function supportsAcpFork(capabilities: AgentCapabilities | null | undefined): boolean {
  const sessionCaps = capabilities?.sessionCapabilities;
  if (!sessionCaps || typeof sessionCaps !== "object" || !("fork" in sessionCaps)) return false;
  const value = (sessionCaps as { fork?: unknown }).fork;
  return value !== null && value !== undefined && value !== false;
}

/** Normalizes `available_commands_update` entries into typed adapter state. */
export function normalizeAcpAvailableCommands(commands: readonly AvailableCommand[]): AcpAvailableCommand[] {
  const result: AcpAvailableCommand[] = [];
  for (const command of commands) {
    const name = command.name.trim();
    if (!name) continue;
    result.push({
      name,
      description: command.description.trim(),
      inputHint: command.input?.hint?.trim() || null
    });
  }
  return result;
}

/** Applies an ACP `compaction_update` patch onto existing compaction state. */
export function applyAcpCompactionUpdate(previous: AcpCompactionState | undefined, update: CompactionUpdate, now: string): AcpCompactionState {
  let summary = previous?.summary ?? "";
  if (update.summary === null) summary = "";
  else if (Array.isArray(update.summary)) summary = update.summary.map(acpContentBlockText).filter(Boolean).join("\n");
  let error = previous?.error ?? null;
  if (update.error === null) error = null;
  else if (typeof update.error === "string") error = update.error;
  return { status: update.status, summary, error, createdAt: previous?.createdAt ?? now };
}

/** Appends a streamed `compaction_summary_chunk` to an existing or newly created compaction state. */
export function applyAcpCompactionSummaryChunk(previous: AcpCompactionState | undefined, update: CompactionSummaryChunk, now: string): AcpCompactionState {
  const chunk = acpContentBlockText(update.content);
  return {
    status: previous?.status ?? "in_progress",
    summary: `${previous?.summary ?? ""}${chunk}`,
    error: previous?.error ?? null,
    createdAt: previous?.createdAt ?? now
  };
}

/** Renders a compaction state as a concise timeline milestone string. */
export function acpCompactionMilestoneText(state: AcpCompactionState): string {
  const trimmedSummary = state.summary.trim();
  const boundedSummary = trimmedSummary.length > COMPACTION_SUMMARY_MAX_CHARS
    ? `${trimmedSummary.slice(0, COMPACTION_SUMMARY_MAX_CHARS)}…`
    : trimmedSummary;
  switch (state.status) {
    case "in_progress":
      return boundedSummary ? `Compacting conversation context: ${boundedSummary}` : "Compacting conversation context…";
    case "completed":
      return boundedSummary ? `Context compacted: ${boundedSummary}` : "Context compacted";
    case "failed":
      return state.error?.trim() ? `Context compaction failed: ${state.error.trim()}` : "Context compaction failed";
    case "cancelled":
      return "Context compaction cancelled";
    default:
      return boundedSummary ? `Context compaction: ${boundedSummary}` : "Context compaction";
  }
}
