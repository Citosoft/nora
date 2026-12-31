import { createBotThread, finalAssistantText, runnableBinding, watchConversation } from "@main/bots/conversations/runner";
import type { Conversation, ConversationSource, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ConversationHeader, ConversationSummary } from "@shared/types/conversation/queries.types";
import type { NoraWorkerOperations, NoraWorkerReport, StartWorkerToolInput } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { resolveBotBinding } from "./botBinding";
import { ownsWorker } from "./workerOwnership";
import { workerWorkspace } from "./workerWorkspace";
import { resolveWorkspaceTarget } from "./workspaceTarget";
import { withDoneCriteria } from "@main/bots/conversations/doneCriteria";
import { findBotTarget } from "./botTarget";
import { requireReadOnlyCommands, shortenedReport, workerStatus } from "./workerStatus";
import { createDeviceWorkers } from "@main/nora-tools/devices/workers";

/** Workers one thread may have working at once; keeps a runaway plan from flooding the machine with agents. */
export const WORKER_LIMIT = 8;
const WORKER: ConversationSource = { kind: "worker" };

export function createWorkerOperations(options: NoraToolOperationOptions): NoraWorkerOperations {
  const deps = { host: options.host, nextId: options.nextId };
  const deviceWorkers = createDeviceWorkers(options);
  const isWorkerOf = (conversation: Conversation, parent: Conversation): boolean =>
    ownsWorker(conversation, parent, conversation.parentId ? options.host.header(conversation.parentId)?.conversation ?? null : null);
  const latestRun = (id: string): ConversationSummary["latestRun"] =>
    options.host.summaries().find((summary) => summary.conversation.id === id)?.latestRun ?? null;
  const workerOf = (id: string, parent: Conversation): ConversationHeader => {
    const header = options.host.header(id);
    if (!header || !isWorkerOf(header.conversation, parent)) throw new Error(`No worker thread with id "${id}" belongs to this thread. Use the ids start_thread returned.`);
    return header;
  };
  const busy = (id: string): boolean => {
    const header = options.host.header(id);
    return !!header && workerStatus(header, null) === "running";
  };
  const report = (id: string, parent: Conversation): NoraWorkerReport => {
    const header = workerOf(id, parent);
    const latest = latestRun(id);
    const status = workerStatus(header, latest);
    const finished = status === "completed" || status === "failed" || status === "interrupted";
    const text = finished && latest ? finalAssistantText(deps, id, latest.id) : null;
    return { id, title: header.conversation.title, status, report: text ? shortenedReport(text) : null, failure: latest?.failure?.message ?? null };
  };
  /** Resolves once the worker stops being busy; re-checks only on run and request events, which are what change that. */
  const settle = async (id: string, signal: AbortSignal, timeoutMs: number): Promise<void> => {
    const after = options.host.eventCursor();
    if (!busy(id)) return;
    await watchConversation(deps, { conversationId: id, after, signal, timeoutMs,
      settle: (event) => (event.payload.kind === "run" || event.payload.kind === "request") && !busy(id) ? true : undefined });
  };

  const create = async (input: StartWorkerToolInput, parent: Conversation, access: WorkspaceRef["access"]): Promise<{ id: string; runsAs: string; workspace: WorkspaceRef }> => {
    const target = input.bot ?? (parent.bot && !input.provider && !input.model ? parent.bot.botId : undefined);
    if (target && (input.provider || input.model)) throw new Error("Pass either a bot or a provider and model, not both: a bot runs on its own model.");
    const base: WorkspaceRef = { ...resolveWorkspaceTarget(options, parent, input.workspace), access };
    const bot = target ? findBotTarget(options, base.projectId, target) : null;
    const binding = bot?.binding ?? await resolveBotBinding(input, parent.provider, base, options);
    if (access === "read") await requireReadOnlyCommands(options.host, binding, base);
    const workspace = await workerWorkspace(input, base, options.workerWorkspaces);
    const initialInstruction = { runId: options.nextId(), instruction: withDoneCriteria(input.prompt, input.done) };
    const done = input.done ? { done: input.done } : {};
    if (bot) {
      const id = await createBotThread(deps, parent, bot, workspace, input.title, { source: WORKER, initialInstruction, ...done });
      return { id, runsAs: `${bot.name} (${bot.binding.kind} / ${bot.binding.model})`, workspace };
    }
    const own = parent.provider;
    // Permission policies belong to a provider, not a model, so a worker on the caller's provider keeps the trust the user gave the caller.
    const sameProvider = binding.kind === own.kind && binding.instanceId === own.instanceId;
    const provider = await runnableBinding(deps, sameProvider ? { ...binding, permissionPolicy: binding.permissionPolicy ?? own.permissionPolicy } : binding, workspace, "The worker's");
    const receipt = await options.host.execute({ kind: "create", commandId: options.nextId(), conversationId: options.nextId(), title: input.title.slice(0, 100),
      workspace, provider, parentId: parent.id, source: WORKER, initialInstruction, ...done });
    return { id: receipt.conversationId, runsAs: `${provider.kind} / ${provider.model}`, workspace };
  };
  const submit = (id: string, prompt: string) =>
    options.host.execute({ kind: "submit", commandId: options.nextId(), conversationId: id, runId: options.nextId(), instruction: prompt });

  return {
    async start(input, context) {
      const parent = context.conversation;
      if (parent.source?.kind === "worker") throw new Error("A worker thread cannot start workers of its own. Do this part here instead.");
      const working = options.host.summaries().filter(({ conversation }) => isWorkerOf(conversation, parent) && busy(conversation.id)).length + await deviceWorkers.busyCount(parent);
      if (working >= WORKER_LIMIT) throw new Error(`This thread already has ${WORKER_LIMIT} workers running. Wait for some with wait_for_threads before starting more.`);
      const access = input.access ?? "write";
      if (access === "write" && parent.workspace.access !== "write") throw new Error("This thread only reads its workspace, so its workers can only read it too. Pass access read.");
      if (input.device) return deviceWorkers.start(input.device, input, access, context);
      const { id, runsAs, workspace } = await create(input, parent, access);
      return { id, title: input.title, runsAs, access, workspace };
    },
    async message(id, prompt, { conversation: parent }) {
      const readOnlyCaller = "This thread only reads its workspace, so it cannot send instructions to a worker with write access.";
      const remote = deviceWorkers.find(id, parent);
      if (remote) {
        if (parent.workspace.access === "read" && remote.access === "write") throw new Error(readOnlyCaller);
        await deviceWorkers.message(remote, prompt);
        return { id, title: remote.title };
      }
      const header = workerOf(id, parent);
      if (parent.workspace.access === "read" && header.conversation.workspace.access === "write") {
        throw new Error(readOnlyCaller);
      }
      await submit(id, prompt);
      return { id, title: header.conversation.title };
    },
    async wait(input, { conversation: parent }, signal) {
      const ids = input.ids?.length ? [...new Set(input.ids)]
        : options.host.summaries().filter(({ conversation }) => isWorkerOf(conversation, parent) && !conversation.archivedAt).map(({ conversation }) => conversation.id)
          .concat(deviceWorkers.startedBy(parent).filter((link) => link.ownerId === parent.id).map((link) => link.conversationId));
      if (!ids.length) throw new Error("This thread has no workers to wait for. Start one with start_thread.");
      const workers = ids.map((id) => {
        const remote = deviceWorkers.find(id, parent);
        if (remote) return { settle: (until: AbortSignal) => deviceWorkers.settle(remote, until, input.timeoutMs), report: () => deviceWorkers.report(remote) };
        workerOf(id, parent);
        return { settle: (until: AbortSignal) => settle(id, until, input.timeoutMs), report: async () => report(id, parent) };
      });
      // One controller ends every watch: the caller giving up, or the first worker to finish in "any" mode.
      const done = new AbortController();
      const forward = (): void => done.abort();
      signal.addEventListener("abort", forward, { once: true });
      try {
        // A watch also ends at the time limit, when every other one does too, so any end finishes an "any" wait.
        await Promise.all(workers.map((worker) => worker.settle(done.signal).then(() => { if (input.mode === "any") done.abort(); })));
      } finally { signal.removeEventListener("abort", forward); }
      return Promise.all(workers.map((worker) => worker.report()));
    }
  };
}
