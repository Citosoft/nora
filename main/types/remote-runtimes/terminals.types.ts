import type { RemoteTerminalEvent } from "@shared/types/remote-access/remoteRuntimes.types";
import type { RealtimeSocket, ScheduleTimer } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { TerminalClientMessage, TerminalSize } from "@shared/types/remote-access/workbench.types";
import type { RuntimeSessionOptions } from "./service.types";

export interface RemoteTerminalsOptions {
  session: Pick<RuntimeSession, "client" | "hostname">;
  openSocket: RuntimeSessionOptions["openSocket"];
  schedule: ScheduleTimer;
  now(): number;
  onEvent(terminalId: string, event: RemoteTerminalEvent): void;
}
/** Live connections to one computer's terminals, for the ones this window has shown. */
export interface RemoteTerminals {
  /** Follows a terminal until it is let go, and returns what is known of its output. */
  watch(terminalId: string): string;
  input(terminalId: string, data: string): void;
  resize(terminalId: string, size: TerminalSize): void;
  unwatch(terminalId: string): void;
  dispose(): void;
}
export interface TerminalConnection {
  recent: string;
  end: number;
  size: TerminalSize | null;
  attempts: number;
  /** Told again to a window that starts following it later. */
  status: Exclude<RemoteTerminalEvent, { kind: "output" }>;
  /** Replaced on every attempt, so a late answer to an old one is ignored. */
  link: TerminalLink | null;
  cancelRetry: (() => void) | null;
}
export interface TerminalLink { socket: RealtimeSocket | null; open: boolean; heardAt: number; timers: Set<() => void>; send(message: TerminalClientMessage): void }
