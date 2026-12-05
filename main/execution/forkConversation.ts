import { createHash } from "node:crypto";
import type { Conversation, ConversationRun, ConversationSnapshot, PendingFork, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { ForkCommand, ForkConversationDeps, PreparedFork } from "@main/types/execution/fork.types";
import { ExecutionCommandError } from "./errors";

const TERMINAL_RUN_STATES = new Set<ConversationRun["state"]>(["completed", "failed", "interrupted"]);

/** Deterministic, bounded identity for copied runs and items in a forked thread. */
export function forkIdentity(...parts: string[]): string {
  return `fork:${createHash("sha256").update(JSON.stringify(parts)).digest("hex")}`;
}

export function forkedConversationTitle(title: string): string {
  const trimmed = title.trim() || "Untitled";
  if (trimmed.endsWith(" (fork)")) return trimmed.slice(0, 200);
  const suffix = " (fork)";
  return `${trimmed.slice(0, 200 - suffix.length)}${suffix}`;
}

/**
 * Resolves the provider-native message UUID to truncate/resume at when forking on a deferred-fork provider (Claude).
 * Assistant messages carry `nativeMessageId` (`SDKAssistantMessage.uuid`); user messages map to their run's `nativeTurnId`.
 */
export function resolveResumeSessionAt(
  target: Extract<TimelineItem, { kind: "message" }>,
  runs: readonly ConversationRun[]
): string | undefined {
  if (target.role === "assistant") return target.nativeMessageId;
  const run = runs.find((entry) => entry.id === target.runId);
  return run?.nativeTurnId ?? undefined;
}

/** Copies runs and timeline items up to and including `targetIndex` with fresh IDs for the forked conversation. */
export function sliceForkHistory(
  conversationId: string,
  source: Pick<ConversationSnapshot, "runs" | "items">,
  targetIndex: number
): { runs: ConversationRun[]; items: TimelineItem[] } {
  const keptItems = source.items.slice(0, targetIndex + 1);
  const keptRunIds = new Set(keptItems.map((item) => item.runId));
  const runIdMap = new Map<string, string>();
  const runs: ConversationRun[] = [];
  for (const run of source.runs) {
    if (!keptRunIds.has(run.id)) continue;
    const mappedId = forkIdentity(conversationId, "run", run.id);
    runIdMap.set(run.id, mappedId);
    const { steering: _steering, ...rest } = run;
    runs.push({
      ...rest,
      id: mappedId,
      conversationId,
      attemptId: forkIdentity(mappedId, "attempt"),
      state: TERMINAL_RUN_STATES.has(run.state) ? run.state : "interrupted",
      review: "unavailable"
    });
  }
  const items: TimelineItem[] = keptItems.map((item) => {
    const runId = runIdMap.get(item.runId) ?? forkIdentity(conversationId, "run", item.runId);
    const id = forkIdentity(conversationId, "item", item.id);
    if (item.kind === "review") {
      const { undo: _undo, ...review } = item;
      return { ...review, id, runId };
    }
    return { ...item, id, runId };
  });
  return { runs, items };
}

/** Validates the source thread, performs eager native forking when the provider supports it, and copies prior history. */
export async function prepareConversationFork(command: ForkCommand, deps: ForkConversationDeps): Promise<PreparedFork> {
  const source = deps.store.snapshot(command.sourceConversationId);
  if (!source) throw new ExecutionCommandError("missing", "Conversation does not exist");
  if (source.conversation.workspace.environmentId !== deps.store.environmentId) {
    throw new ExecutionCommandError("environment", "Workspace belongs to a different execution host");
  }
  if (source.conversation.group || source.conversation.direct) {
    throw new ExecutionCommandError("invalid", "Group and direct chats use chat branching instead of native forking");
  }
  const sourceNativeId = source.conversation.nativeConversationId;
  if (!sourceNativeId) {
    throw new ExecutionCommandError("invalid", "This thread does not have a native session to fork yet");
  }
  const targetIndex = source.items.findIndex((item) => item.id === command.itemId);
  const target = targetIndex >= 0 ? source.items[targetIndex] : undefined;
  if (!target || target.kind !== "message") {
    throw new ExecutionCommandError("invalid", "The selected message was not found in this thread");
  }
  const workspace = await deps.workspaces.prepare(source.conversation.workspace);
  const provider = deps.providers.resolve(source.conversation.provider.kind, source.conversation.provider.instanceId);
  let nativeConversationId: string | null = null;
  let pendingFork: PendingFork | undefined;
  if (provider.forkSession) {
    let forked: { nativeConversationId: string } | null;
    try {
      forked = await provider.forkSession({ ...source.conversation, workspace });
    } catch (error) {
      throw new ExecutionCommandError("unavailable", error instanceof Error && error.message
        ? error.message : "The runtime could not fork this session");
    }
    if (!forked) {
      throw new ExecutionCommandError("invalid", "The configured runtime does not support native session forking");
    }
    nativeConversationId = forked.nativeConversationId;
  } else if (provider.capabilities.fork) {
    const resumeSessionAt = resolveResumeSessionAt(target, source.runs);
    pendingFork = { sourceNativeConversationId: sourceNativeId, ...(resumeSessionAt ? { resumeSessionAt } : {}) };
  } else {
    throw new ExecutionCommandError("invalid", "The configured runtime does not support native session forking");
  }
  const now = deps.now();
  const { runs, items } = sliceForkHistory(command.conversationId, source, targetIndex);
  const conversation: Conversation = {
    id: command.conversationId,
    ...(source.conversation.source ? { source: source.conversation.source } : {}),
    ...(source.conversation.role !== undefined ? { role: source.conversation.role } : {}),
    ...(source.conversation.bot ? { bot: source.conversation.bot } : {}),
    ...(source.conversation.done ? { done: source.conversation.done } : {}),
    title: forkedConversationTitle(source.conversation.title),
    workspace,
    provider: source.conversation.provider,
    parentId: source.conversation.id,
    nativeConversationId,
    ...(pendingFork ? { pendingFork } : {}),
    archivedAt: null,
    queuePaused: false,
    createdAt: now,
    updatedAt: now
  };
  return { conversation, runs, items };
}
