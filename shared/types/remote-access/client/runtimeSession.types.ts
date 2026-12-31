import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { LoadState } from "@shared/types/remote-access/client/loadState.types";
import type { RealtimeConnection, RealtimeDeps, RealtimeListener, RealtimeStatus, ScheduleTimer } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";

export type RuntimeCompatibility = { compatible: true; message: null } | { compatible: false; message: string };

/** Whether a feature is usable on this runtime, with the reason shown in place of the control when it is not. */
export type CapabilityGate = { enabled: true; reason: null } | { enabled: false; reason: string };

export interface RuntimeSessionSnapshot {
  info: LoadState<RuntimeInfo>;
  compatibility: RuntimeCompatibility | null;
  connection: RealtimeStatus;
  /** What is happening about info that failed to load: `none` when only the user can fix it (or nothing failed). */
  infoRetry: "none" | "scheduled" | "running";
  /** False when the runtime lacks the `realtime` capability: screens refresh on demand instead. */
  liveUpdates: boolean;
}

export type SessionEventsListener = (events: readonly ConversationEvent[]) => void;
/** Reloads state after the runtime dropped events this client still needed. */
export type SessionResetListener = () => Promise<void>;

/** One connected runtime: its client, capability handshake and realtime stream, shared by every screen that shows it. */
export interface RuntimeSession {
  readonly runtimeId: string;
  readonly hostname: string;
  readonly client: RuntimeClient;
  getSnapshot(): RuntimeSessionSnapshot;
  subscribe(listener: () => void): () => void;
  onEvents(listener: SessionEventsListener): () => void;
  onReset(listener: SessionResetListener): () => void;
  start(): void;
  /** Reloads runtime info and reconnects, e.g. after the user taps "Try again". */
  retry(): void;
  resume(): void;
  dispose(): void;
}

export interface RuntimeSessionDeps {
  runtimeId: string;
  hostname: string;
  client: RuntimeClient;
  createConnection: (deps: Pick<RealtimeDeps, "requestTicket" | "fetchEvents" | "socketUrl">, listener: RealtimeListener) => RealtimeConnection;
  /** Called whenever an authenticated request to the runtime succeeded, to remember "last connected". */
  onConnected: (at: Date) => void;
  now: () => Date;
  /** Times the automatic retries while the computer can't be reached. */
  schedule: ScheduleTimer;
}

export interface RuntimeEndpoint {
  installationId: string;
  hostname: string;
}

export interface RuntimeSessionRegistry {
  /** The live session for a runtime, created on first use and replaced if its hostname changed. */
  get(endpoint: RuntimeEndpoint): RuntimeSession;
  resumeAll(): void;
  disposeAll(): void;
}
