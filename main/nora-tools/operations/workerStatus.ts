import type { ConversationHeader, ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ProviderBinding, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { NoraWorkerStatus } from "@main/types/nora-tools/noraTools.types";
import type { BotConversationHost } from "@main/types/bots/conversations.types";

const REPORT_MAX_CHARS = 12_000;

/** Pending requests come first: a worker stopped on the user is not "running", whatever its run says. */
export function workerStatus(header: ConversationHeader, latest: Pick<NonNullable<ConversationSummary["latestRun"]>, "state"> | null): NoraWorkerStatus {
  const request = header.pendingRequests.find((entry) => entry.status === "pending");
  if (request) return request.kind === "approval" ? "needs-approval" : "needs-input";
  if (header.activeRuns.length) return "running";
  if (header.queuedRuns.length) return header.conversation.queuePaused ? "paused" : "running";
  if (!latest) return "ready";
  return latest.state === "completed" ? "completed" : latest.state === "failed" ? "failed" : "interrupted";
}

export const shortenedReport = (text: string): string => text.length > REPORT_MAX_CHARS
  ? `${text.slice(0, REPORT_MAX_CHARS)}\n[…report shortened; read_thread has the rest]` : text;

export async function requireReadOnlyCommands(host: Pick<BotConversationHost, "catalog">, binding: Pick<ProviderBinding, "kind" | "instanceId">, workspace: WorkspaceRef): Promise<void> {
  const catalog = await host.catalog(binding.kind, binding.instanceId, workspace);
  if (catalog.status !== "available") throw new Error(`The worker's provider is unavailable: ${catalog.failure.message}`);
  if (!catalog.catalog.capabilities.readOnlyCommands) {
    throw new Error(`${binding.kind} cannot enforce read-only command execution. Choose a provider with read-only command support from list_models, or use write access in an isolated worktree.`);
  }
}
