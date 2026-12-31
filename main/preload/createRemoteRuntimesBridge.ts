import { remoteRoutinesChannel, remoteRoutinesReplySchema, remoteBotsChannel, remoteBotsReplySchema, remoteWorkbenchChannel, remoteWorkbenchReplySchema, remoteTerminalChannel, remoteTerminalEventChannel, remoteTerminalReplySchema, remoteTerminalUpdateSchema, remoteServersChannel, remoteServersReplySchema, remoteAgentsChannel, remoteAgentsReplySchema, remoteBootChannel, remoteBootReplySchema, remoteRuntimesChangedChannel, remoteRuntimesChannel, remoteRuntimesReplySchema, remoteRuntimesViewSchema, remoteWorkspacesChannel, remoteWorkspacesReplySchema } from "@shared/remote-access/remoteRuntimes";
import type { RemoteRuntimesBridge } from "@shared/ipc/types/remoteRuntimesGateway.types";
import type { RemoteRuntimesView, RemoteTerminalUpdate } from "@shared/types/remote-access/remoteRuntimes.types";
import { invokeIpc } from "./invokeIpc";
import { subscribeToIpcEvent } from "./subscribeToIpcEvent";

export function createRemoteRuntimesBridge(): RemoteRuntimesBridge {
  return {
    async request(input) {
      const reply = remoteRuntimesReplySchema.safeParse(await invokeIpc(remoteRuntimesChannel, input));
      if (!reply.success) throw new Error("Nora returned an incompatible response for your other computers");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.view;
    },
    async boot(runtimeId) {
      const reply = remoteBootReplySchema.safeParse(await invokeIpc(remoteBootChannel, { runtimeId }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this computer");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.boot;
    },
    async workspaces(runtimeId, request) {
      const reply = remoteWorkspacesReplySchema.safeParse(await invokeIpc(remoteWorkspacesChannel, { runtimeId, request }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this computer");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.response;
    },
    async botDefinitions(runtimeId, request) {
      const reply = remoteBotsReplySchema.safeParse(await invokeIpc(remoteBotsChannel, { runtimeId, request }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this computer");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.response;
    },
    async routines(runtimeId, request) {
      const reply = remoteRoutinesReplySchema.safeParse(await invokeIpc(remoteRoutinesChannel, { runtimeId, request }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this computer");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.response;
    },
    async workbench(runtimeId, request) {
      const reply = remoteWorkbenchReplySchema.safeParse(await invokeIpc(remoteWorkbenchChannel, { runtimeId, request }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this computer");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.response;
    },
    async terminal(runtimeId, terminalId, action) {
      const reply = remoteTerminalReplySchema.safeParse(await invokeIpc(remoteTerminalChannel, { runtimeId, terminalId, action }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this terminal");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.output;
    },
    onTerminal: (listener) => subscribeToIpcEvent<RemoteTerminalUpdate>(remoteTerminalEventChannel, (input) => {
      const update = remoteTerminalUpdateSchema.safeParse(input);
      if (update.success) listener(update.data);
    }),
    async agentAccounts(runtimeId, request) {
      const reply = remoteAgentsReplySchema.safeParse(await invokeIpc(remoteAgentsChannel, { runtimeId, request }));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this computer");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.response;
    },
    async setUpServer(input) {
      const reply = remoteServersReplySchema.safeParse(await invokeIpc(remoteServersChannel, input));
      if (!reply.success) throw new Error("Nora returned an incompatible response for this server");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.outcome;
    },
    onChanged: (listener) => subscribeToIpcEvent<RemoteRuntimesView>(remoteRuntimesChangedChannel, (input) => {
      const view = remoteRuntimesViewSchema.safeParse(input);
      if (view.success) listener(view.data);
    })
  };
}
