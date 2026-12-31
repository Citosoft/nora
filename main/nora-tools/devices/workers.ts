import { findAssistantText, runnableBinding, resolveBotRunnableBinding } from "@main/bots/conversations/runner";
import { withDoneCriteria } from "@main/bots/conversations/doneCriteria";
import { resolveBotBinding } from "@main/nora-tools/operations/botBinding";
import { findBotTarget } from "@main/nora-tools/operations/botTarget";
import { findWorkspace } from "@main/nora-tools/operations/workspaceTarget";
import { requireReadOnlyCommands, shortenedReport, workerStatus } from "@main/nora-tools/operations/workerStatus";
import type { DeviceEndpoint, DeviceThreadLink, DeviceWorkers, ReachedDevice } from "@main/types/nora-tools/devices.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import type { Conversation, ConversationRun, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ConversationHeader } from "@shared/types/conversation/queries.types";
import { deviceCatalogs, NO_DEVICES, reachDevice } from "./reach";

/** How often a wait checks again without being told of a change, so it ends if the device drops off. */
const RECHECK_MS = 30_000;

const startedByCaller = (link: DeviceThreadLink, caller: Conversation): boolean =>
  link.ownerId === caller.id || (!!caller.bot && link.ownerBotId === caller.bot.botId);

/** The same project has the same ID on every device, so the caller's own workspace is used there when that device has it. */
function deviceWorkspace({ runtime, boot }: ReachedDevice, caller: Conversation, target: string | undefined): WorkspaceRef {
  if (target) return findWorkspace(boot.workspaces, target).workspace;
  const same = boot.workspaces.find((entry) => entry.id === caller.workspace.projectId);
  if (same) return same.workspace;
  throw new Error(`${runtime.name} does not have this thread's workspace. Pass one of its own: ${boot.workspaces.map((entry) => entry.name).join(", ") || "none are open there"}.`);
}

/**
 * Threads agents start on the user's other computers. Each is an ordinary thread there, with that computer's own files,
 * sign-ins and permissions; only this computer knows which thread started it.
 */
export function createDeviceWorkers(options: NoraToolOperationOptions): DeviceWorkers {
  const { devices, deviceThreads } = options;
  const endpointOf = (link: DeviceThreadLink): DeviceEndpoint => {
    const endpoint = devices?.endpoint(link.runtimeId);
    if (!endpoint) throw new Error("Its device is no longer on the user's account.");
    return endpoint;
  };
  const readHeader = async (link: DeviceThreadLink, endpoint: DeviceEndpoint): Promise<ConversationHeader | null> => {
    const reply = await endpoint.read({ schemaVersion: 1, environmentId: link.runtimeId, kind: "header", conversationId: link.conversationId });
    return reply.kind === "header" ? reply.header : null;
  };
  const busy = (header: ConversationHeader | null): boolean => !!header && workerStatus(header, null) === "running";
  const latestRun = async (link: DeviceThreadLink, endpoint: DeviceEndpoint): Promise<ConversationRun | null> => {
    const reply = await endpoint.read({ schemaVersion: 1, environmentId: link.runtimeId, kind: "history", conversationId: link.conversationId, scope: "runs", limit: 50 });
    if (reply.kind !== "history" || reply.page.scope !== "runs") return null;
    return reply.page.runs.reduce<ConversationRun | null>((latest, run) => !latest || run.createdAt >= latest.createdAt ? run : latest, null);
  };
  const reportText = async (link: DeviceThreadLink, endpoint: DeviceEndpoint, runId: string): Promise<string | null> => {
    const reply = await endpoint.read({ schemaVersion: 1, environmentId: link.runtimeId, kind: "history", conversationId: link.conversationId, scope: "timeline", limit: 200 });
    return reply.kind === "history" && reply.page.scope === "timeline" ? findAssistantText(reply.page.items, runId) : null;
  };
  const deviceName = (runtimeId: string): string => devices?.view().runtimes.find((entry) => entry.runtimeId === runtimeId)?.name ?? "another device";
  const startedBy = (caller: Conversation): readonly DeviceThreadLink[] => deviceThreads?.list().filter((link) => startedByCaller(link, caller)) ?? [];

  return {
    startedBy,
    find: (id, caller) => startedBy(caller).find((link) => link.conversationId === id) ?? null,
    async start(device, input, access, { conversation: caller }) {
      if (!deviceThreads) throw new Error(NO_DEVICES);
      if (input.isolation === "worktree") throw new Error("A separate worktree cannot be created on another device. Leave isolation out to use its checkout.");
      if (input.bot && (input.provider || input.model)) throw new Error("Pass either a bot or a provider and model, not both: a bot runs on its own model.");
      const reached = await reachDevice(options, device, caller);
      const { runtime, endpoint, boot } = reached;
      const workspace: WorkspaceRef = { ...deviceWorkspace(reached, caller, input.workspace), access };
      const site = { boot: () => boot, host: deviceCatalogs(runtime.runtimeId, endpoint) };
      const bot = input.bot ? findBotTarget(site, workspace.projectId, input.bot) : null;
      // Trust the user gave this thread here says nothing about the other device, so its own default permissions apply.
      const provider = bot ? await resolveBotRunnableBinding(site, bot, workspace)
        : await runnableBinding(site, await resolveBotBinding(input, { ...caller.provider, permissionPolicy: null }, workspace, site), workspace, `${runtime.name}'s`);
      if (access === "read") await requireReadOnlyCommands(site.host, provider, workspace);
      const conversationId = options.nextId();
      await endpoint.execute({ kind: "create", commandId: options.nextId(), conversationId, title: input.title.slice(0, 100), workspace, provider, parentId: null,
        ...(bot ? { botId: bot.id } : {}), ...(input.done ? { done: input.done } : {}),
        initialInstruction: { runId: options.nextId(), instruction: withDoneCriteria(input.prompt, input.done) } });
      deviceThreads.add({ conversationId, runtimeId: runtime.runtimeId, title: input.title.slice(0, 100), ownerId: caller.id, ownerBotId: caller.bot?.botId ?? null, access });
      return { id: conversationId, title: input.title, runsAs: `${bot ? `${bot.name} ` : ""}${provider.kind} / ${provider.model}`, access, workspace, device: runtime.name };
    },
    async busyCount(caller) {
      const states = await Promise.all(startedBy(caller).map(async (link) => {
        try { return busy(await readHeader(link, endpointOf(link))); } catch { return false; }
      }));
      return states.filter(Boolean).length;
    },
    async message(link, prompt) {
      await endpointOf(link).execute({ kind: "submit", commandId: options.nextId(), conversationId: link.conversationId, runId: options.nextId(), instruction: prompt });
    },
    settle(link, signal, timeoutMs) {
      return new Promise((resolve) => {
        let finished = false, checking = false, again = false;
        let unwatch = (): void => {};
        const finish = (): void => {
          if (finished) return;
          finished = true; clearTimeout(limit); clearInterval(recheck); signal.removeEventListener("abort", finish); unwatch(); resolve();
        };
        const check = async (): Promise<void> => {
          if (checking) { again = true; return; }
          checking = true;
          do {
            again = false;
            try { if (!busy(await readHeader(link, endpointOf(link)))) finish(); } catch { finish(); }
          } while (again && !finished);
          checking = false;
        };
        const limit = setTimeout(finish, timeoutMs);
        const recheck = setInterval(() => void check(), RECHECK_MS);
        signal.addEventListener("abort", finish, { once: true });
        const endpoint = devices?.endpoint(link.runtimeId);
        if (!endpoint || signal.aborted) { finish(); return; }
        unwatch = endpoint.watch({ conversationId: link.conversationId, onChange: ({ item }) => { if (!item) void check(); }, onClosed: finish });
        void check();
      });
    },
    async report(link) {
      const base = { id: link.conversationId, title: link.title, device: deviceName(link.runtimeId) };
      try {
        const endpoint = endpointOf(link);
        const [header, latest] = await Promise.all([readHeader(link, endpoint), latestRun(link, endpoint)]);
        if (!header) return { ...base, status: "unreachable", report: null, failure: "the thread no longer exists there" };
        const status = workerStatus(header, latest);
        const finished = status === "completed" || status === "failed" || status === "interrupted";
        const text = finished && latest ? await reportText(link, endpoint, latest.id) : null;
        return { ...base, title: header.conversation.title, status, report: text ? shortenedReport(text) : null, failure: latest?.failure?.message ?? null };
      } catch (cause) {
        return { ...base, status: "unreachable", report: null, failure: cause instanceof Error ? cause.message : null };
      }
    }
  };
}
