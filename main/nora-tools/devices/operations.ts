import { listedThreads, threadTranscript } from "@main/nora-tools/operations/threadViews";
import { listedWorkspaces, readProviderModels } from "@main/nora-tools/operations/app";
import type { NoraDeviceInfo, NoraDeviceOperations } from "@main/types/nora-tools/devices.types";
import type { NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { RemoteRuntime } from "@shared/types/remote-access/remoteRuntimes.types";
import { deviceCatalogs, deviceProblem, NO_DEVICES, reachDevice, requireDeviceAccess } from "./reach";

const HISTORY_PAGE = 200;

const contents = (boot: NativeBoot): Pick<NoraDeviceInfo, "workspaces" | "providers" | "bots"> => ({
  workspaces: boot.workspaces.map((entry) => entry.name), providers: boot.providers.map((entry) => entry.label),
  bots: (boot.personalization.bots?.global ?? []).map((entry) => entry.name)
});
const NOTHING = { workspaces: [], providers: [], bots: [] };

/** What agents can see of the user's other computers. Starting and following threads there is in `workers.ts`. */
export function createDeviceOperations(options: NoraToolOperationOptions): NoraDeviceOperations {
  const { devices } = options;
  const describe = async (runtime: RemoteRuntime): Promise<NoraDeviceInfo> => {
    const base = { id: runtime.runtimeId, name: runtime.name, environment: runtime.environment };
    const problem = deviceProblem(runtime);
    if (problem) return { ...base, problem, ...NOTHING };
    try {
      const boot = await devices?.endpoint(runtime.runtimeId)?.boot();
      return boot ? { ...base, problem: null, ...contents(boot) } : { ...base, problem: "no longer on the user's account", ...NOTHING };
    } catch (cause) { return { ...base, problem: cause instanceof Error ? cause.message : "it could not be reached", ...NOTHING }; }
  };
  /** Bots see only the threads they started, on other devices as on this one. */
  const mayRead = (conversationId: string, { audience, conversation }: NoraToolContext): boolean => audience === "nora"
    || !!options.deviceThreads?.list().some((link) => link.conversationId === conversationId && !!conversation.bot && link.ownerBotId === conversation.bot.botId);

  return {
    async list({ conversation }) {
      const here: NoraDeviceInfo = { id: null, name: devices?.name ?? "This device", environment: null, problem: null, ...contents(options.boot()) };
      if (!devices) return { devices: [here], note: NO_DEVICES };
      requireDeviceAccess(options, conversation);
      const view = devices.view();
      const note = view.status === "signed-out" ? "The user is signed out of Nora, so their other devices cannot be listed."
        : view.message ?? (view.status === "idle" || view.status === "loading" ? "The user's other devices are still loading; try again shortly." : null);
      return { devices: [here, ...await Promise.all(view.runtimes.map(describe))], note };
    },
    async workspaces(device, { conversation }) {
      const { boot } = await reachDevice(options, device, conversation);
      return listedWorkspaces(boot.workspaces, null);
    },
    async models(device, { conversation }) {
      const { runtime, endpoint, boot } = await reachDevice(options, device, conversation);
      const workspace = (boot.workspaces.find((entry) => entry.id === conversation.workspace.projectId) ?? boot.workspaces[0])?.workspace;
      if (!workspace) throw new Error(`${runtime.name} has no workspaces yet.`);
      return readProviderModels(boot.providers, deviceCatalogs(runtime.runtimeId, endpoint), workspace);
    },
    async threads(device, query, context) {
      const { runtime, endpoint, boot } = await reachDevice(options, device, context.conversation);
      const reply = await endpoint.read({ schemaVersion: 1, environmentId: runtime.runtimeId, kind: "summaries" });
      if (reply.kind !== "summaries") throw new Error(`${runtime.name}'s threads could not be read.`);
      return listedThreads(reply.summaries.filter(({ conversation }) => mayRead(conversation.id, context)), boot.workspaces, query, null);
    },
    async readThread(device, conversationId, limit, context) {
      const { runtime, endpoint } = await reachDevice(options, device, context.conversation);
      const environmentId = runtime.runtimeId;
      const header = mayRead(conversationId, context) ? await endpoint.read({ schemaVersion: 1, environmentId, kind: "header", conversationId }) : null;
      if (header?.kind !== "header" || !header.header) throw new Error(`No thread with id "${conversationId}" on ${runtime.name}. Call list_threads with that device for the ids.`);
      const history = await endpoint.read({ schemaVersion: 1, environmentId, kind: "history", conversationId, scope: "timeline", limit: HISTORY_PAGE });
      if (history.kind !== "history") throw new Error("This thread's history could not be read.");
      return threadTranscript(header.header.conversation.title, history.page, limit);
    }
  };
}
