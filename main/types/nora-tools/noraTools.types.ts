import type { AppIcon } from "@shared/types/apps/apps.types";
import type { UpdateAppInput } from "@main/types/apps/apps.types";
import type { AgentSettings, AgentSettingsPatch } from "@shared/types/nora-tools/settings.types";
import type { Conversation, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ChatQuestionHandler } from "@main/types/execution/provider.types";
import type { ConnectorSubject } from "@shared/types/connectors/connectors.types";
import type { NoraToolAudience } from "@shared/types/nora-tools/noraTools.types";
import type { AskBotWait } from "@shared/nora-tools/askBot";
import type { LoopDefinition, LoopRun, LoopRoleOutcome } from "@shared/appTypes";
import type { LoopTrigger } from "@shared/types/loopTrigger.types";
import type { SecretScope, SecretSummary } from "@shared/types/secrets/secrets.types";
import type { SecretCommandResult, SecretJobWaitOutcome, SecretPromptOutcome, SecretRunOutcome, SecretRunProgress } from "@main/types/secrets/secrets.types";
import type { BotMemoryEntry, BotAvatarEyes, BotAvatarPalette, BotAvatarShape, BotDefinition, EffectiveBot } from "@shared/types/bots/bots.types";
import type { BotHomeFileName } from "@shared/types/bots/home.types";
import type { BotHomeMemoryHit } from "@main/types/bots/home.types";
import type { RoutineSchedule, RoutineTrigger } from "@shared/types/bots/routines.types";
import type { BotGuardrails } from "@shared/types/bots/guardrails.types";
import type { AppDefinition, AppRenderData, AppSpecInput } from "@shared/types/apps/apps.types";
import type { TaskImportSource, TaskImportSyncResult } from "@shared/types/tasks/importSources.types";
import type { JsonValue } from "@main/jsonValue";
import type { TaskSource } from "@shared/types/tasks/taskSource.types";
import type {
  BrowserConsoleEntry,
  BrowserOpenOptions,
  BrowserPageInfo,
  BrowserPauseRequestOptions,
  BrowserPauseResult,
  BrowserScreenshotResult,
  BrowserSnapshotOptions,
  BrowserSnapshotResult,
  BrowserTargetInput
} from "@main/types/browser/browserCdp.types";
import type { DesktopWindowInfo } from "@shared/types/computer-use/computerUse.types";
import type {
  ComputerUseClickInput,
  ComputerUseKeyInput,
  ComputerUseScrollInput,
  ComputerUseTypeInput,
  ComputerUseWindowStateOptions,
  ComputerUseWindowStateResult
} from "@main/types/computer-use/driver.types";
import type {
  ObsidianNoteDetail,
  ObsidianNoteSummary,
  ObsidianSearchHit,
  ObsidianWriteResult,
  ResolvedObsidianWorkspaceTarget
} from "@shared/types/obsidian/obsidian.types";
import type { ObsidianVaultConfig } from "@shared/types/obsidian/settings.types";
import type {
  ObsidianAppendNoteInput,
  ObsidianListNotesInput,
  ObsidianReadNoteInput,
  ObsidianSearchInput,
  ObsidianWriteNoteInput
} from "@main/types/obsidian/obsidian.types";

/** Where a runtime reaches Nora's own tools for one conversation; the token identifies that conversation. */
export interface NoraToolEndpoint { url: string; token: string; questionTool?: "ask_user"; }
/** Null for conversations that do not get Nora's tools (group and direct chats, which run on Nora's coordinators). */
export type NoraToolEndpointResolver = (conversation: Conversation) => Promise<NoraToolEndpoint | null>;
/**
 * A remote MCP server added to one run: Nora's own tools or a connector, both reached over loopback with a bearer token.
 * `trustedTools` run without an approval prompt; `toolTimeoutSeconds` raises the runtime's per-call limit.
 */
export interface RunMcpServer {
  name: string;
  url: string;
  token: string;
  trustedTools?: readonly string[];
  toolTimeoutSeconds?: number;
}
/** Per-run additions for a conversation: Nora's tool endpoint, connectors and guidance that changes between runs, such as a bot's saved notes. */
export interface NoraRunContext {
  tools: NoraToolEndpoint | null;
  /** Connectors added in Nora, reached through its gateway. */
  connectors: readonly RunMcpServer[];
  /** Names of the runtime account's own connectors this thread may use (a bot's choice); absent or empty means none. */
  accountConnectors?: readonly string[];
  /**
   * How to use Nora's tools. Providers send it only when they mount the `nora` MCP server (see runSessionGuidance), so a
   * runtime is never told to call tools it lacks. Stable across a thread's turns, like `guidance`.
   */
  toolGuidance: string | null;
  /** Session context that does not depend on Nora's tools (bot home, saved notes); kept stable across a thread's turns so providers can cache the conversation behind it. */
  guidance: string | null;
  /** Context for this turn only (saved-note changes), sent in front of the user's instruction. */
  turnNotes: string | null;
}
export type NoraRunContextResolver = (conversation: Conversation) => Promise<NoraRunContext>;
/** The next run's additions as separate parts, read without resolving an endpoint or freezing notes. */
export interface NoraRunContextPreview {
  tools: boolean;
  /** How many connectors the run would get. */
  connectors: number;
  toolGuidance: string | null;
  notesGuidance: string | null;
  turnNotes: string | null;
}
/** What a run-context preview reads of a thread; a thread about to be created can be described before it exists. */
export type RunContextSubject = Pick<Conversation, "id" | "bot" | "group" | "direct" | "workspace" | "source">;
export interface NoraRunContextSource {
  resolve: NoraRunContextResolver;
  preview(subject: RunContextSubject): NoraRunContextPreview;
}
/** The calling thread and which tool set it gets; `chat` is the group or direct chat a bot thread answers in. */
export interface NoraToolContext {
  conversation: Conversation;
  audience: Exclude<NoraToolAudience, "member">;
  chat?: Conversation;
  askUser?: ChatQuestionHandler;
}

export interface BotModelInput { provider?: string; model?: string; }
/** A bot's optional extra model choices and run guardrails; on update `null` clears one and omitting it keeps it. */
export interface BotRuntimeInput {
  /** Used when the primary provider or model is unavailable. */
  fallbackModel?: BotModelInput | null;
  /** A lighter model for routines and heartbeats. */
  routineModel?: BotModelInput | null;
  guardrails?: BotGuardrails | null;
}
export interface BotAvatarInput { shape?: BotAvatarShape; colour?: BotAvatarPalette; eyes?: BotAvatarEyes; }
export interface CreateBotToolInput extends BotModelInput, BotAvatarInput, BotRuntimeInput {
  name: string;
  role?: string;
  instructions?: string;
  availability?: "everywhere" | "workspace";
  sharing?: "private" | "shared";
  connectorIds?: readonly string[];
}
export interface UpdateBotToolInput extends BotModelInput, BotAvatarInput, BotRuntimeInput {
  id: string;
  name?: string;
  role?: string;
  instructions?: string;
  connectorIds?: readonly string[];
}
export interface NoraBotOperations {
  create(input: CreateBotToolInput, context: NoraToolContext): Promise<BotDefinition>;
  update(input: UpdateBotToolInput, context: NoraToolContext): Promise<BotDefinition>;
  list(context: NoraToolContext): EffectiveBot[];
}

export interface NoraWorkspaceInfo { id: string; name: string; kind: string; path: string; branch: string | null; current: boolean; }
export interface NoraProviderModels { readOnlyCommands: boolean; kind: string; instanceId: string; label: string; models: readonly { id: string; name: string }[]; unavailable: string | null; }
export interface NoraSettingsOperations {
  read(): Promise<AgentSettings>;
  update(patch: AgentSettingsPatch): Promise<AgentSettings>;
}

export interface NoraAppOperations {
  workspaces(context: NoraToolContext): NoraWorkspaceInfo[];
  models(context: NoraToolContext): Promise<NoraProviderModels[]>;
}

export type NoraTerminalKind = "local" | "workspace";
export interface NoraTerminalInfo {
  id: string;
  name: string;
  kind: NoraTerminalKind;
  status: string;
  host: string;
  cwd: string;
  branch: string | null;
  lastLine: string;
  busy: boolean;
}
export interface OpenNoraTerminalInput {
  kind: NoraTerminalKind;
  /** Display name for a new workspace terminal; ignored for the local dock. */
  name?: string;
}
export interface NoraTerminalOperations {
  list(context: NoraToolContext): NoraTerminalInfo[];
  open(input: OpenNoraTerminalInput, context: NoraToolContext): Promise<NoraTerminalInfo>;
  paste(id: string, text: string, context: NoraToolContext): Promise<NoraTerminalInfo>;
}

export interface NoraThreadQuery { allWorkspaces: boolean; includeSettled: boolean; limit: number; }
export interface NoraThreadInfo { id: string; title: string; workspace: string; bot: string | null; status: string; updatedAt: string; current: boolean; }
export interface NoraThreadMessage { role: "user" | "assistant"; text: string; createdAt: string; }
export interface NoraThreadTranscript { title: string; messages: readonly NoraThreadMessage[]; truncated: boolean; }
export interface NoraThreadOperations {
  list(query: NoraThreadQuery, context: NoraToolContext): NoraThreadInfo[];
  read(conversationId: string, limit: number, context: NoraToolContext): NoraThreadTranscript;
}

export interface NoraChatMessage { author: string; text: string; createdAt: string; }
export interface NoraChatHistory { title: string; messages: readonly NoraChatMessage[]; more: boolean; }
export interface NoraChatOperations {
  /** Chat messages older than the newest `skip`, newest last; only for a bot thread's own group or direct chat. */
  history(skip: number, limit: number, context: NoraToolContext): NoraChatHistory;
}

export interface NoraTaskInfo { link: string; id: string; path: string; title: string; column: string; columnId: string; completed: boolean; source: TaskSource | null; dueDate: string | null; }
/** Where a model-created task came from; recorded in the task file's frontmatter. */
export interface CreateNoraTaskSourceInput { system: string; externalId?: string; url?: string; }
export interface CreateNoraTaskInput { title: string; details?: string; column?: string; source?: CreateNoraTaskSourceInput; dueDate?: string; }
export interface NoraTaskDetail { task: NoraTaskInfo; content: string; }
export interface SaveNoraTaskImportSourceInput {
  id?: string;
  name: string;
  connectorId: string;
  tool: string;
  args: Record<string, JsonValue>;
  select: string;
  column?: string | null;
  intervalMinutes?: number | null;
  enabled?: boolean;
  syncNow?: boolean;
}

export interface NoraTaskImportSourceOperations {
  list(context: NoraToolContext): TaskImportSource[];
  save(input: SaveNoraTaskImportSourceInput, context: NoraToolContext): Promise<{
    source: TaskImportSource;
    sync: TaskImportSyncResult | null;
  }>;
  run(id: string, context: NoraToolContext): Promise<TaskImportSyncResult>;
  remove(id: string, context: NoraToolContext): TaskImportSource;
}

export interface NoraTaskOperations {
  list(context: NoraToolContext): Promise<NoraTaskInfo[]>;
  create(input: CreateNoraTaskInput, context: NoraToolContext): Promise<NoraTaskInfo>;
  move(path: string, column: string, context: NoraToolContext): Promise<NoraTaskInfo>;
  read(id: string, context: NoraToolContext): Promise<NoraTaskDetail>;
  start(id: string, context: NoraToolContext): Promise<NoraTaskInfo>;
  finish(id: string, context: NoraToolContext): Promise<NoraTaskInfo>;
}

/** A workflow role as the tools describe it; `agent` is a provider kind or instance id, defaulting to the thread's provider. */
export type WorkflowRoleToolInput = WorkflowAgentInput | ({ id?: string; name: string } & (
  | { kind: "condition"; expression: string; whenTrue: string | null; whenFalse: string | null }
  | { kind: "connector-action"; connectorId: string; toolName: string; arguments: import("@shared/types/loop.types").WorkflowInput }
  | { kind: "approval"; instructions: string; approval: import("@shared/types/loop.types").LoopApprovalConfig; reworkStageId?: string }
));
interface WorkflowAgentInput { id?: string; name: string; kind: "writer" | "reviewer"; agent?: string; model?: string | null; botId?: string; reworkStageId?: string; instructions: string; }
export interface WorkflowLimitsToolInput { maxIterations?: number; maxDurationMinutes?: number; roleTimeoutMinutes?: number; }
export interface CreateWorkflowToolInput {
  name: string;
  description?: string;
  /** Prompt shown on the run screen's goal box. */
  goalHint?: string;
  /** Goal every run starts with; empty or omitted asks for one each run. */
  defaultGoal?: string;
  stages: readonly WorkflowRoleToolInput[];
  limits?: WorkflowLimitsToolInput;
  /** When the workflow starts by itself; omitted means manual. */
  trigger?: LoopTrigger;
  /** Arms an automatic trigger; omitted leaves a new automatic trigger paused. */
  triggerEnabled?: boolean;
}
export interface UpdateWorkflowToolInput {
  id: string;
  name?: string;
  description?: string;
  goalHint?: string;
  defaultGoal?: string;
  /** Replaces the ordered stages when present. */
  stages?: readonly WorkflowRoleToolInput[];
  limits?: WorkflowLimitsToolInput;
  /** Replaces the trigger; the new trigger starts paused unless `triggerEnabled` says otherwise or its kind is unchanged. */
  trigger?: LoopTrigger;
  triggerEnabled?: boolean;
}
export interface RunWorkflowToolInput { id: string; objective?: string; taskId?: string; }
export type WorkflowRunControl = "pause" | "resume" | "cancel";
export interface NoraWorkflowInfo { definition: LoopDefinition; latestRun: LoopRun | null; }
export interface NoraWorkflowOperations {
  report(input: { output?: import("@shared/types/loop.types").WorkflowJson; attemptId: string; outcome: LoopRoleOutcome; summary: string; reviewFiles?: string[]; links?: Array<{ label: string; url: string }> }, context: NoraToolContext): Promise<void>;
  list(context: NoraToolContext): Promise<NoraWorkflowInfo[]>;
  create(input: CreateWorkflowToolInput, context: NoraToolContext): Promise<LoopDefinition>;
  update(input: UpdateWorkflowToolInput, context: NoraToolContext): Promise<LoopDefinition>;
  run(input: RunWorkflowToolInput, context: NoraToolContext): Promise<LoopRun>;
  readRun(runId: string, context: NoraToolContext): Promise<LoopRun>;
  controlRun(runId: string, action: WorkflowRunControl, context: NoraToolContext): Promise<LoopRun>;
}

/** A worker runs as a saved bot (`bot`) or on a provider and model from list_models; both default to the calling thread's. */
export interface StartWorkerToolInput extends BotModelInput { title: string; prompt: string; done?: string; bot?: string;
  /** Id or name of the open workspace to work in; the caller's own when omitted. */
  workspace?: string; access?: "read" | "write"; isolation?: "worktree" | "shared";
  /** Another of the user's devices to run on (id or name); this one when omitted. */
  device?: string; }
export interface NoraWorkerStart { workspace: WorkspaceRef; id: string; title: string; runsAs: string; access: "read" | "write";
  /** Set when it runs on another device. */
  device?: string; }
/** Where a worker stands: still working, stopped on the user, paused, or finished its latest turn (or never started one: ready). */
export type NoraWorkerStatus = "running" | "needs-approval" | "needs-input" | "paused" | "completed" | "failed" | "interrupted" | "ready"
  /** On another device that cannot be reached now. */
  | "unreachable";
export interface NoraWorkerReport { id: string; title: string; status: NoraWorkerStatus; report: string | null; failure: string | null; device?: string; }
export interface WaitForWorkersInput { ids?: readonly string[]; mode: "all" | "any"; timeoutMs: number; }
/** Worker threads a Nora thread starts and collects; every operation is scoped to the caller's own workers. */
export interface NoraWorkerOperations {
  start(input: StartWorkerToolInput, context: NoraToolContext): Promise<NoraWorkerStart>;
  message(id: string, prompt: string, context: NoraToolContext): Promise<{ id: string; title: string }>;
  wait(input: WaitForWorkersInput, context: NoraToolContext, signal: AbortSignal): Promise<NoraWorkerReport[]>;
}

export type AskBotResult =
  | { status: "replied"; botName: string; conversationId: string; reply: string }
  | { status: "working"; botName: string; conversationId: string; reason: "notify" | "timeout" };
export interface NoraAskOperations {
  /**
   * Runs the bot in its own child thread of the caller.
   * `notify` (default) returns once work is started and posts the answer into the caller when it finishes;
   * `reply` waits for the final answer in this tool call.
   */
  ask(bot: string, message: string, wait: AskBotWait, context: NoraToolContext, signal: AbortSignal): Promise<AskBotResult>;
}
/** A new note in a scope, or a correction/re-scoping of one of the thread's own saved notes by id. */
export type RememberInput =
  | { kind: "add"; text: string; scope: "bot" | "workspace" }
  | { kind: "update"; memoryId: string; text?: string; scope?: "bot" | "workspace" };
export interface NoraMemoryOperations {
  remember(input: RememberInput, context: NoraToolContext): { note: BotMemoryEntry; updated: boolean };
  recall(query: string, context: NoraToolContext): BotMemoryEntry[];
  recallMarkdown?(query: string, context: NoraToolContext): Promise<BotHomeMemoryHit[]>;
  forget(memoryId: string, context: NoraToolContext): BotMemoryEntry;
}

export interface NoraBotHomeOperations {
  readFile(target: BotHomeFileName | `memory/${string}`, context: NoraToolContext): Promise<string>;
  writeFile(input: { file: BotHomeFileName; content?: string; delete?: boolean }, context: NoraToolContext): Promise<string>;
  readSkill(skillId: string, context: NoraToolContext): Promise<string>;
  readKnowledge(fileName: string, context: NoraToolContext): Promise<string>;
  appendDailyLog(input: { entry: string; date?: string }, context: NoraToolContext): Promise<string>;
}

export interface RequestSecretToolInput { name: string; purpose: string; scope: SecretScope; multiline: boolean; }
export interface RunWithSecretsToolInput {
  command: string;
  secrets: readonly string[];
  timeoutSeconds: number;
  waitSeconds?: number;
  onProgress?: (progress: SecretRunProgress) => void;
}
export interface WaitSecretCommandToolInput {
  jobId: string;
  waitSeconds: number;
  onProgress?: (progress: SecretRunProgress) => void;
}
/** Secrets as a thread uses them: by name only. No operation returns a value. */
export interface NoraSecretOperations {
  request(input: RequestSecretToolInput, context: NoraToolContext, signal: AbortSignal): Promise<Exclude<SecretPromptOutcome["kind"], "allowed">>;
  list(context: NoraToolContext): SecretSummary[];
  /** False when no such secret was saved. */
  remove(name: string, scope: SecretScope, context: NoraToolContext): boolean;
  run(input: RunWithSecretsToolInput, context: NoraToolContext, signal: AbortSignal): Promise<SecretRunOutcome>;
  wait(input: WaitSecretCommandToolInput, context: NoraToolContext, signal: AbortSignal): Promise<SecretJobWaitOutcome>;
  stop(jobId: string, context: NoraToolContext): Promise<SecretCommandResult>;
}

/** App operations the tools call; each acts as the user would in Nora, scoped to the calling thread. */
/** Apps the agent builds for the user (the Apps section), as distinct from `NoraAppOperations`, which describes Nora itself. */
export interface NoraAppsOperations {
  guide(): string;
  listConnectorTools(connectorId: string | undefined, context: NoraToolContext): Promise<string>;
  sample(input: SampleAppSourceToolInput, context: NoraToolContext): Promise<JsonValue>;
  sampleFile(input: SampleAppFileToolInput, context: NoraToolContext): Promise<JsonValue>;
  create(input: CreateAppToolInput, context: NoraToolContext): Promise<AppDefinition>;
  update(input: UpdateAppToolInput, context: NoraToolContext): Promise<AppDefinition>;
  read(id: string, context: NoraToolContext): { app: AppDefinition; data: AppRenderData };
}
export interface SampleAppSourceToolInput { sourceId: string; connectorId: string; tool: string; args: Record<string, JsonValue>; }
export interface SampleAppFileToolInput { sourceId: string; path: string; }
export interface CreateAppToolInput { name: string; spec: AppSpecInput; suggestions?: readonly string[]; icon?: AppIcon; }
/** A builder thread always says which version it changed, so its saves never overwrite edits it has not seen. */
export type UpdateAppToolInput = UpdateAppInput & { baseVersion: number };

export interface NoraRoutineInfo {
  id: string;
  botId: string;
  name: string;
  instruction: string;
  active: boolean;
  timezone: string;
  schedule: string;
  workspaceId: string;
  runIn: "chat" | "thread";
  missedPolicy: "skip" | "run-once";
  quietWhenOk?: boolean;
  useHeartbeatFile?: boolean;
  /** Why guardrails paused the routine, when they did. */
  autoPausedReason?: string;
  nextRunAt: string | null;
}
export interface CreateNoraRoutineInput {
  botId?: string;
  name: string;
  instruction: string;
  schedule: RoutineSchedule;
  active?: boolean;
  timezone?: string;
  workspaceId?: string;
  runIn?: "chat" | "thread";
  missedPolicy?: "skip" | "run-once";
  quietWhenOk?: boolean;
  useHeartbeatFile?: boolean;
  trigger?: RoutineTrigger;
}
export interface UpdateNoraRoutineInput {
  id: string;
  botId?: string;
  name?: string;
  instruction?: string;
  schedule?: RoutineSchedule;
  active?: boolean;
  timezone?: string;
  workspaceId?: string;
  runIn?: "chat" | "thread";
  missedPolicy?: "skip" | "run-once";
  quietWhenOk?: boolean;
  useHeartbeatFile?: boolean;
  /** Replaces the trigger when passed; omitted keeps the current one. */
  trigger?: RoutineTrigger;
}
export interface NoraRoutineOperations {
  list(botId: string | undefined, context: NoraToolContext): NoraRoutineInfo[];
  create(input: CreateNoraRoutineInput, context: NoraToolContext): NoraRoutineInfo;
  update(input: UpdateNoraRoutineInput, context: NoraToolContext): NoraRoutineInfo;
  remove(id: string, botId: string | undefined, context: NoraToolContext): NoraRoutineInfo;
}

export interface NoraBrowserOperations {
  listPages(context: NoraToolContext): BrowserPageInfo[];
  open(url: string, options: BrowserOpenOptions, context: NoraToolContext): Promise<BrowserPageInfo>;
  navigate(pageId: string, url: string, context: NoraToolContext): Promise<BrowserPageInfo>;
  snapshot(pageId: string, options: BrowserSnapshotOptions, context: NoraToolContext): Promise<BrowserSnapshotResult>;
  click(pageId: string, target: BrowserTargetInput, context: NoraToolContext): Promise<{ page: BrowserPageInfo; describedTarget: string }>;
  fill(pageId: string, target: Pick<BrowserTargetInput, "ref" | "selector">, value: string, submit: boolean, context: NoraToolContext): Promise<{ page: BrowserPageInfo; describedTarget: string }>;
  press(pageId: string, key: string, modifiers: readonly string[] | undefined, context: NoraToolContext): Promise<{ page: BrowserPageInfo; key: string }>;
  evaluate(pageId: string, expression: string, context: NoraToolContext): Promise<{ page: BrowserPageInfo; output: string }>;
  screenshot(pageId: string, fullPage: boolean, context: NoraToolContext): Promise<BrowserScreenshotResult>;
  consoleLogs(pageId: string, limit: number | undefined, context: NoraToolContext): BrowserConsoleEntry[];
  pauseForUser(pageId: string, reason: string, options: BrowserPauseRequestOptions, context: NoraToolContext, signal: AbortSignal): Promise<BrowserPauseResult>;
  close(pageId: string, context: NoraToolContext): Promise<boolean>;
}

export interface NoraComputerUseOperations {
  listWindows(context: NoraToolContext): Promise<DesktopWindowInfo[]>;
  getWindowState(windowId: string, options: ComputerUseWindowStateOptions, context: NoraToolContext, signal: AbortSignal): Promise<ComputerUseWindowStateResult>;
  click(input: ComputerUseClickInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  typeText(input: ComputerUseTypeInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  pressKey(input: ComputerUseKeyInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
  scroll(input: ComputerUseScrollInput, context: NoraToolContext, signal: AbortSignal): Promise<string>;
}

export interface NoraObsidianOperations {
  isEnabled(): boolean;
  listVaults(context: NoraToolContext): {
    vaults: ObsidianVaultConfig[];
    workspaceTarget: ResolvedObsidianWorkspaceTarget | null;
  };
  listNotes(input: ObsidianListNotesInput, context: NoraToolContext): Promise<{
    vaultId: string;
    vaultName: string;
    folder: string | null;
    notes: ObsidianNoteSummary[];
  }>;
  searchNotes(input: ObsidianSearchInput, context: NoraToolContext): Promise<{
    vaultId: string;
    vaultName: string;
    folder: string | null;
    hits: ObsidianSearchHit[];
  }>;
  readNote(input: ObsidianReadNoteInput, context: NoraToolContext): Promise<ObsidianNoteDetail>;
  writeNote(input: ObsidianWriteNoteInput, context: NoraToolContext): Promise<ObsidianWriteResult>;
  appendNote(input: ObsidianAppendNoteInput, context: NoraToolContext): Promise<ObsidianWriteResult>;
}

/** The model-facing view of a connector; the server name runtimes see is left out because tools are reached through the connector's own run. */
export interface NoraConnectorInfo {
  id: string;
  name: string;
  status: "checking" | "connected" | "needs-auth" | "failed" | "disabled";
  enabled: boolean;
  toolCount: number;
  /** Why it is not connected, when the server said. */
  message?: string;
}
/** A gallery service not yet added, with what adding it takes. */
export interface NoraConnectorGalleryInfo {
  id: string;
  name: string;
  summary: string;
  category: string;
  /** True when the service needs an OAuth app of the user's own, which only Settings can collect. */
  needsOwnClient: boolean;
  setupNote?: string;
}
export interface NoraConnectorList {
  connectors: readonly NoraConnectorInfo[];
  available: readonly NoraConnectorGalleryInfo[];
}
/** Which service to add: one from the gallery, or any server's own https URL that signs in with OAuth. */
export type AddNoraConnectorInput = { galleryId: string } | { name: string; url: string };
export interface NoraConnectorOperations {
  list(): NoraConnectorList;
  add(input: AddNoraConnectorInput): Promise<NoraConnectorInfo>;
  /** In chat the user starts OAuth from the authorization card. */
  signIn(id: string, context: NoraToolContext, signal: AbortSignal): Promise<NoraConnectorInfo>;
  /** Turns a connector on or off, or re-checks its connection and tools when `enabled` is omitted. */
  update(id: string, enabled: boolean | undefined): Promise<NoraConnectorInfo>;
  remove(id: string): Promise<string>;
}

export interface NoraToolDeps {
  connectors: NoraConnectorOperations;
  asks: NoraAskOperations;
  apps: NoraAppsOperations;
  browser: NoraBrowserOperations;
  computerUse: NoraComputerUseOperations;
  obsidian: NoraObsidianOperations;
  memory: NoraMemoryOperations;
  secrets: NoraSecretOperations;
  context(conversationId: string): NoraToolContext | null;
  bots: NoraBotOperations;
  botHome: NoraBotHomeOperations;
  app: NoraAppOperations;
  devices: import("./devices.types").NoraDeviceOperations;
  settings: NoraSettingsOperations;
  threads: NoraThreadOperations;
  chats: NoraChatOperations;
  tasks: NoraTaskOperations;
  taskImportSources: NoraTaskImportSourceOperations;
  terminals: NoraTerminalOperations;
  routines: NoraRoutineOperations;
  workflows: NoraWorkflowOperations;
  workers: NoraWorkerOperations;
}
/** The connectors a run receives; satisfied by the connector service. */
export interface RunContextConnectors {
  /**
   * The connectors this thread gets: usable ones whose access admits its workspace and bot, narrowed to `only` when a thread
   * names its own. OAuth connectors that still need sign-in are included so a tool call can open an authorize card.
   * `conversationIds` (asking thread first) scopes that card.
   */
  endpoints(subject: ConnectorSubject, only?: readonly string[], conversationIds?: readonly string[]): Promise<RunMcpServer[]>;
  activeCount(subject: ConnectorSubject, only?: readonly string[]): number;
}
/** The runtime account connectors a thread's subject may use, read live so a bot's change applies on its next turn. */
export type RunContextAccountConnectors = (subject: ConnectorSubject) => readonly string[];
/** Looks up a thread's parent id so connector authorize cards can surface on ancestor chats. */
export type RunContextParentLookup = (conversationId: string) => string | null;
export interface NoraToolServer {
  resolve: NoraToolEndpointResolver;
  running(): boolean;
  close(): Promise<void>;
}
