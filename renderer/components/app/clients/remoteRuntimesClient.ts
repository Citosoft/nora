import type { RemoteRuntimesBridge } from "@shared/ipc/types/remoteRuntimesGateway.types";

export const remoteRuntimesClient: RemoteRuntimesBridge = {
  request: (input) => window.nora.remoteRuntimes.request(input),
  boot: (runtimeId) => window.nora.remoteRuntimes.boot(runtimeId),
  botDefinitions: (runtimeId, request) => window.nora.remoteRuntimes.botDefinitions(runtimeId, request),
  routines: (runtimeId, request) => window.nora.remoteRuntimes.routines(runtimeId, request),
  workspaces: (runtimeId, request) => window.nora.remoteRuntimes.workspaces(runtimeId, request),
  workbench: (runtimeId, request) => window.nora.remoteRuntimes.workbench(runtimeId, request),
  terminal: (runtimeId, terminalId, action) => window.nora.remoteRuntimes.terminal(runtimeId, terminalId, action),
  onTerminal: (listener) => window.nora.remoteRuntimes.onTerminal(listener),
  agentAccounts: (runtimeId, request) => window.nora.remoteRuntimes.agentAccounts(runtimeId, request),
  setUpServer: (input) => window.nora.remoteRuntimes.setUpServer(input),
  onChanged: (listener) => window.nora.remoteRuntimes.onChanged(listener)
};
