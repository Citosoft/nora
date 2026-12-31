import type { CreateTerminalPayload } from "@shared/appTypes";
import type { SessionGateway } from "@shared/ipc/types/sessionGateway.types";
import { parseRemoteTerminalSession, remoteTerminalSessionId } from "@/components/app/logic/remote-workbench/terminalSessions";
import { noraSessionClient } from "./noraSessionClient";
import { remoteRuntimesClient } from "./remoteRuntimesClient";

type TerminalGateway = Pick<
  SessionGateway,
  | "renameTerminal"
  | "createTerminal"
  | "focusTerminal"
  | "restartTerminal"
  | "stopTerminal"
  | "clearTerminal"
  | "destroyTerminal"
  | "openLocalTerminal"
  | "getLocalTerminalState"
  | "onLocalTerminalStateChanged"
  | "onTerminalData"
  | "sendTerminalInput"
  | "getTerminalBuffer"
  | "resizeTerminal"
  | "sendWindowEnter"
  | "restartLocalTerminal"
  | "clearLocalTerminal"
  | "destroyLocalTerminal"
  | "focusWorktree"
>;

export const noraTerminalClient: TerminalGateway = {
  ...noraSessionClient,
  createTerminal: (payload: CreateTerminalPayload) => noraSessionClient.createTerminal(payload),
  // Terminals on other computers use the same views, told apart by their session ID.
  async sendTerminalInput(sessionId, data) {
    const remote = parseRemoteTerminalSession(sessionId);
    if (!remote) return noraSessionClient.sendTerminalInput(sessionId, data);
    await remoteRuntimesClient.terminal(remote.runtimeId, remote.terminalId, { kind: "input", data });
  },
  async resizeTerminal(sessionId, cols, rows) {
    const remote = parseRemoteTerminalSession(sessionId);
    if (!remote) return noraSessionClient.resizeTerminal(sessionId, cols, rows);
    await remoteRuntimesClient.terminal(remote.runtimeId, remote.terminalId, { kind: "resize", columns: cols, rows });
  },
  getTerminalBuffer(sessionId) {
    const remote = parseRemoteTerminalSession(sessionId);
    return remote ? remoteRuntimesClient.terminal(remote.runtimeId, remote.terminalId, { kind: "watch" }) : noraSessionClient.getTerminalBuffer(sessionId);
  },
  onTerminalData(listener) {
    const stopLocal = noraSessionClient.onTerminalData(listener);
    const stopRemote = remoteRuntimesClient.onTerminal(({ runtimeId, terminalId, event }) => {
      if (event.kind === "output") listener({ sessionId: remoteTerminalSessionId(runtimeId, terminalId), data: event.data });
    });
    return () => { stopLocal(); stopRemote(); };
  }
};
