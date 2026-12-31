const PREFIX = "remote-terminal:";

/** The ID a terminal on another computer has in this window's terminal views, beside this computer's own. */
export const remoteTerminalSessionId = (runtimeId: string, terminalId: string): string => `${PREFIX}${runtimeId}:${terminalId}`;

export function parseRemoteTerminalSession(sessionId: string): { runtimeId: string; terminalId: string } | null {
  if (!sessionId.startsWith(PREFIX)) return null;
  const separator = sessionId.lastIndexOf(":");
  return { runtimeId: sessionId.slice(PREFIX.length, separator), terminalId: sessionId.slice(separator + 1) };
}
