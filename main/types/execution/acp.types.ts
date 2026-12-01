import type { NoraRunContextResolver } from "@main/types/nora-tools/noraTools.types";
import type { ClientContext, InitializeResponse, NewSessionResponse, PlanEntry, RequestPermissionRequest, RequestPermissionResponse, SessionNotification, SessionUpdate, ToolCall, ToolCallUpdate } from "@agentclientprotocol/sdk";
import type { AcpProviderKind } from "@shared/types/provider/providerKind.types";
import type { ProviderCatalog } from "@shared/types/provider/catalog.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import type { EmitProviderUpdate, ProviderExecution } from "./provider.types";

/** How to start an agent's ACP server, taken from the official ACP agent registry. */
export interface AcpLaunchSpec {
  /** Separate ACP adapter executables; omitted means the agent catalog's own aliases and install paths. */
  executables?: readonly string[];
  args: readonly string[];
  env?: Readonly<Record<string, string>>;
}

export interface AcpOptions {
  /** Nora's per-run additions: its tool server and run guidance such as a bot's notes. */
  runContext?: NoraRunContextResolver;
  kind: AcpProviderKind;
  instanceId: string;
  label: string;
  executable: string;
  args: readonly string[];
  environment?: NodeJS.ProcessEnv;
  now: () => string;
  requestLifetimeMs?: number;
  /** Bounds initialize and session setup; prompts are bounded only by interrupts. */
  setupTimeoutMs?: number;
  catalogTtlMs?: number;
  /** Overrides polling/settle windows when recovering backgrounded tools after an early `end_turn`. */
  continuation?: AcpContinuationTiming;
}

/** A running agent process with a completed `initialize` handshake. */
export interface AcpLiveConnection {
  agent: ClientContext;
  init: InitializeResponse;
  closed: Promise<void>;
  close(): void;
}

export interface AcpConnectionHandlers {
  onUpdate(notification: SessionNotification): void;
  onPermission(request: RequestPermissionRequest, signal: AbortSignal): Promise<RequestPermissionResponse>;
  onExit(): void;
}

/** Session setup the agent returned, which drives models, policies and their application. */
export type AcpSessionSetup = Pick<NewSessionResponse, "modes" | "configOptions">;

export interface AcpControlPlan {
  models: ProviderCatalog["models"];
  policies: ProviderCatalog["policies"];
}

/** The ACP calls that apply a conversation's model, reasoning and permission policy to a session. */
export type AcpControlChange =
  | { kind: "mode"; modeId: string }
  | { kind: "config"; configId: string; value: string };

export type AcpControlResolution = { ok: true; changes: AcpControlChange[] } | { ok: false; message: string };

export interface AcpStreamState {
  index: number;
  text: string;
  createdAt: string;
}

export interface AcpContinuationTiming {
  pollIntervalMs?: number;
  messageSettleMs?: number;
  thinkingSettleMs?: number;
  initialIdleSettleMs?: number;
  runningToolTimeoutMs?: number;
}

export type AcpLiveHistoryEntry =
  | { kind: "tool"; toolCallId: string }
  | { kind: "message" | "reasoning"; text: string };

export interface AcpReplayedTool {
  toolCallId: string;
  update: ToolCall | ToolCallUpdate;
  running: boolean;
  daemon: boolean;
}

export type AcpContinuationEntry =
  | { kind: "tool"; tool: AcpReplayedTool }
  | { kind: "message" | "reasoning"; text: string }
  | { kind: "plan"; entries: readonly PlanEntry[] };

export interface AcpContinuationSnapshot {
  anchorFound: boolean;
  anchorTools: readonly AcpReplayedTool[];
  tail: readonly AcpContinuationEntry[];
  hasRunningTools: boolean;
  anchorSettled: boolean;
  signature: string;
}

export interface AcpContinuationDeps {
  unsettledToolIds: readonly string[];
  preEndTurnToolIds: ReadonlySet<string>;
  preEndTurnTail: readonly AcpLiveHistoryEntry[];
  loadSession: () => Promise<readonly SessionUpdate[]>;
  applyTool: (update: ToolCall | ToolCallUpdate) => void;
  applyText: (index: number, kind: "message" | "reasoning", text: string, complete: boolean) => void;
  applyPlan: (entries: readonly PlanEntry[]) => void;
  isCancelled: () => boolean;
  registerCancel: (cancel: () => void) => () => void;
  closed: Promise<void>;
  timing?: AcpContinuationTiming;
  clock?: () => number;
}

export type AcpContinuationOutcome = "completed" | "interrupted" | "disconnected";

export interface AcpTurn {
  execution: ProviderExecution;
  emit: EmitProviderUpdate;
  /** Null until session setup finishes; an interrupt before then cancels the turn without prompting. */
  sessionId: string | null;
  items: Map<string, TimelineItem>;
  message: AcpStreamState | null;
  reasoning: AcpStreamState | null;
  streams: number;
  cancelled: boolean;
  /** Non-terminating tools (e.g. dev servers) whose running state must not hold a turn open. */
  daemonToolIds: Set<string>;
  /** Distinct toolCallIds seen during the live `session/prompt`, in arrival order. */
  liveToolIds: Set<string>;
  /** Ordered tool and completed text blocks emitted during the live `session/prompt`. */
  liveHistory: AcpLiveHistoryEntry[];
  /** Wakes an active post-`end_turn` background-continuation poll immediately on interrupt. */
  cancelContinuation: (() => void) | null;
}

export type AcpPermissionOutcome = RequestPermissionResponse["outcome"];

export interface AcpPendingPermission {
  attemptId: string;
  optionIds: ReadonlySet<string>;
  resolve(outcome: AcpPermissionOutcome): void;
}
