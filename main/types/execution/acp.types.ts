import type { NoraRunContextResolver } from "@main/types/nora-tools/noraTools.types";
import type { ClientContext, CompactionStatus, CompleteElicitationNotification, CreateElicitationRequest, CreateElicitationResponse, CreateTerminalRequest, CreateTerminalResponse, ElicitationPropertySchema, InitializeResponse, KillTerminalRequest, KillTerminalResponse, NewSessionResponse, PlanEntry, ReadTextFileRequest, ReadTextFileResponse, ReleaseTerminalRequest, ReleaseTerminalResponse, RequestPermissionRequest, RequestPermissionResponse, SendRequestOptions, SessionNotification, SessionUpdate, TerminalExitStatus, TerminalOutputRequest, TerminalOutputResponse, ToolCall, ToolCallUpdate, WaitForTerminalExitRequest, WaitForTerminalExitResponse, WriteTextFileRequest, WriteTextFileResponse } from "@agentclientprotocol/sdk";
import type { AcpProviderKind } from "@shared/types/provider/providerKind.types";
import type { ProviderCatalog } from "@shared/types/provider/catalog.types";
import type { ApprovalRequest, ProviderBinding, QuestionRequest, RequestResponse, RuntimeRequest, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { EmitProviderUpdate, ProviderExecution } from "./provider.types";
import type { CursorQuestionOutcome, CursorQuestionRequest } from "./cursorQuestions.types";
import type { TurnAttachmentReader } from "./turnInput.types";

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
  /** Reads files attached to user messages; images go in as image blocks when the agent supports them. */
  attachments: TurnAttachmentReader;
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
  /** Closes the idle ACP child process after this many ms with no active turns. */
  idleCloseMs?: number;
  /** Overrides polling/settle windows when recovering backgrounded tools after an early `end_turn`. */
  continuation?: AcpContinuationTiming;
}

/** A running agent process with a completed `initialize` handshake. */
export interface AcpLiveConnection {
  agent: ClientContext;
  init: InitializeResponse;
  closed: Promise<void>;
  /** Bounded recent stderr output from the agent process, used as diagnostic fallback for generic JSON-RPC errors. */
  recentStderr(): string;
  close(): void;
}

export interface AcpConnectionHandlers {
  onUpdate(notification: SessionNotification): void;
  onPermission(request: RequestPermissionRequest, signal: AbortSignal): Promise<RequestPermissionResponse>;
  onElicitation(request: CreateElicitationRequest, signal: AbortSignal): Promise<CreateElicitationResponse>;
  onElicitationComplete(notification: CompleteElicitationNotification): void;
  onCursorQuestion(request: CursorQuestionRequest, signal: AbortSignal): Promise<{ outcome: CursorQuestionOutcome }>;
  onReadTextFile(request: ReadTextFileRequest, signal: AbortSignal): Promise<ReadTextFileResponse>;
  onWriteTextFile(request: WriteTextFileRequest, signal: AbortSignal): Promise<WriteTextFileResponse>;
  onTerminalCreate(request: CreateTerminalRequest, signal: AbortSignal): Promise<CreateTerminalResponse>;
  onTerminalOutput(request: TerminalOutputRequest, signal: AbortSignal): Promise<TerminalOutputResponse>;
  onTerminalWaitForExit(request: WaitForTerminalExitRequest, signal: AbortSignal): Promise<WaitForTerminalExitResponse>;
  onTerminalKill(request: KillTerminalRequest, signal: AbortSignal): Promise<KillTerminalResponse>;
  onTerminalRelease(request: ReleaseTerminalRequest, signal: AbortSignal): Promise<ReleaseTerminalResponse>;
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

/** Target mode and ACP call used when an approval option switches the session to Auto mode. */
export interface AcpAutoSwitchTarget {
  policyId: string;
  label: string;
  change: AcpControlChange;
}

/** Internal resolution of an ACP permission prompt, optionally carrying a mid-turn mode switch. */
export interface AcpPermissionOutcome {
  response: RequestPermissionResponse;
  switchTarget: AcpAutoSwitchTarget | null;
}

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

export interface AcpAvailableCommand {
  name: string;
  description: string;
  inputHint: string | null;
}

export interface AcpCompactionState {
  status: CompactionStatus;
  summary: string;
  error: string | null;
  createdAt: string;
}

export type AcpControlSnapshot = Pick<ProviderBinding, "model" | "reasoning" | "permissionPolicy">;

export interface AcpControlDelta {
  model?: string;
  reasoning?: string | null;
  permissionPolicy?: string;
}

export interface AcpFilesystemAccess {
  workspaceRoot: string;
  /** Additional absolute directory roots attached to this session alongside `workspaceRoot`. */
  additionalDirectories?: readonly string[];
  readOnly: boolean;
}

export interface AcpTerminalManagerOptions {
  defaultOutputByteLimit?: number;
  killGraceMs?: number;
  onOutput?: (sessionId: string, terminalId: string) => void;
}

export interface AcpExternalSessionsDeps {
  kind: AcpProviderKind;
  instanceId: string;
  label: string;
  now: () => string;
  connect: () => Promise<AcpLiveConnection>;
  requestWithTimeout: <T>(start: (options: SendRequestOptions) => Promise<T>, message: string) => Promise<T>;
  captureLoadUpdates: (sessionId: string, load: () => Promise<void>) => Promise<SessionUpdate[]>;
}

export interface AcpTurn {
  execution: ProviderExecution;
  emit: EmitProviderUpdate;
  /** Null until session setup finishes; an interrupt before then cancels the turn without prompting. */
  sessionId: string | null;
  /** Connection owning this turn's session, used for mid-turn mode updates. */
  live: AcpLiveConnection | null;
  /** Session modes and config options advertised by the agent for this turn. */
  setup: AcpSessionSetup | null;
  items: Map<string, TimelineItem>;
  message: AcpStreamState | null;
  reasoning: AcpStreamState | null;
  streams: number;
  cancelled: boolean;
  prompting: boolean;
  /** Latest control selection known for this turn, used to avoid duplicate control updates. */
  controls: AcpControlSnapshot;
  /** Active context compactions keyed by ACP compactionId. */
  compactions: Map<string, AcpCompactionState>;
  /** Last emitted context reading JSON for deduplication. */
  lastContextJson: string | null;
  /** Maps terminalId -> toolCallId for tool items displaying client-managed terminal output. */
  terminalTools: Map<string, string>;
  /** Aborts in-flight setup requests with `$/cancel_request` on interrupt. */
  setupAbort: AbortController;
  /** Aborts the in-flight `session/prompt` request with `$/cancel_request` on interrupt. */
  promptAbort: AbortController;
  /** Non-terminating tools (e.g. dev servers) whose running state must not hold a turn open. */
  daemonToolIds: Set<string>;
  /** Distinct toolCallIds seen during the live `session/prompt`, in arrival order. */
  liveToolIds: Set<string>;
  /** Ordered tool and completed text blocks emitted during the live `session/prompt`. */
  liveHistory: AcpLiveHistoryEntry[];
  /** Wakes an active post-`end_turn` background-continuation poll immediately on interrupt. */
  cancelContinuation: (() => void) | null;
}

export interface AcpTerminalSnapshot {
  output: string;
  truncated: boolean;
  exitStatus: TerminalExitStatus | null;
}

export type AcpRequestDetails = Pick<RuntimeRequest, "nativeId" | "title"> & (
  Pick<ApprovalRequest, "kind" | "options" | "details"> | Pick<QuestionRequest, "kind" | "questions">
);

export interface AcpPendingRequest {
  attemptId: string;
  nativeId: string;
  respond(response: RequestResponse): void;
  resolveExternally(response: RequestResponse): void;
  cancel(): void;
}

export interface AcpElicitationField {
  key: string;
  schema: ElicitationPropertySchema;
  /** Maps displayed option label back to its schema const/enum value for single/multi-select enums. */
  labelToValue?: Map<string, string>;
}

export interface MappedAcpElicitation {
  details: AcpRequestDetails;
  toResponse(response: RequestResponse): CreateElicitationResponse;
}
