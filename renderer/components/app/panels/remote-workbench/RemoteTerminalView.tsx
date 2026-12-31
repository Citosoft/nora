import { useEffect } from "react";
import { useRemoteTerminalStatus } from "@/components/app/hooks/useRemoteTerminalStatus";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useTerminalSession } from "@/components/app/hooks/useTerminalSession";
import { remoteTerminalSessionId } from "@/components/app/logic/remote-workbench/terminalSessions";
import { releaseDetachedTerminalSession } from "@/components/app/logic/terminalSessionRegistry";
import type { RemoteTerminalStatus, RemoteTerminalViewProps } from "@/components/app/types/remoteWorkbench.types";

const NOTICES: Record<RemoteTerminalStatus, string | null> = {
  connecting: "Connecting…", connected: null, reconnecting: "Reconnecting… What it prints meanwhile will appear here.",
  exited: "This terminal has ended.", missing: "This terminal is no longer open on that computer."
};

/** A terminal on another computer, in the same view as this computer's own. */
export function RemoteTerminalView({ runtimeId, terminal, online }: RemoteTerminalViewProps) {
  const { resolvedTheme, terminalThemeId, terminalFontId } = useSessionCenterPorts();
  const status = useRemoteTerminalStatus(runtimeId, terminal.id);
  const sessionId = remoteTerminalSessionId(runtimeId, terminal.id);
  const { containerRef, viewportRef, terminalThemeBackground } = useTerminalSession({ sessionId, resetVersion: 0, submission: null,
    canSendInput: online && status === "connected", resolvedTheme, terminalThemeId, terminalFontId, submitEnterMode: "carriage-return" });
  // After the view above has let go of it. Main keeps its output for the next time it is shown.
  useEffect(() => () => releaseDetachedTerminalSession(sessionId), [sessionId]);
  const notice = NOTICES[status];
  return <section aria-label={`Terminal ${terminal.name}`} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
    {notice && <p role="status" className="shrink-0 border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">{notice}</p>}
    <div ref={containerRef} className="flex min-h-0 flex-1 flex-col overflow-hidden p-2" style={{ backgroundColor: terminalThemeBackground }}>
      <div ref={viewportRef} className="min-h-0 w-full flex-1 overflow-hidden" />
    </div>
  </section>;
}
