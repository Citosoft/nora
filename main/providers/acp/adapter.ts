import { conversationGuidance } from "@shared/conversations/guidance";
import { normalizeAdditionalDirectories } from "@shared/conversations/additionalDirectories";
import { createHash } from "node:crypto";
import { acpMcpServers } from "./runMcpServers";
import { hasNoraToolServer, instructionWithTurnNotes, optionalRunContext, runMcpServers, runSessionGuidance } from "@main/nora-tools/endpoint";
import { homedir } from "node:os";
import { methods, RequestError } from "@agentclientprotocol/sdk";
import { buildProviderTurnInput, encodedImages, noNativeImages } from "@main/execution/turnInput";
import type { CompleteElicitationNotification, ContentBlock, CreateElicitationRequest, CreateElicitationResponse, McpServer, NewSessionRequest, RequestPermissionRequest, RequestPermissionResponse, SendRequestOptions, SessionNotification, SessionUpdate, ToolCall, ToolCallUpdate } from "@agentclientprotocol/sdk";
import type { AcpAvailableCommand, AcpContinuationOutcome, AcpControlChange, AcpControlDelta, AcpLiveConnection, AcpOptions, AcpPermissionOutcome, AcpSessionSetup, AcpStreamState, AcpTurn } from "@main/types/execution/acp.types";
import type { ChatQuestionHandler, EmitProviderUpdate, ExecutionProvider, ProviderExecution } from "@main/types/execution/provider.types";
import type { ExternalSessionReader } from "@main/types/execution/externalSessions.types";
import type { Conversation, ExecutionFailure, RequestResponse, RuntimeRequest, TimelineItem, ToolActivity, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ProviderCapabilities } from "@shared/types/provider/capabilities.types";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";
import type { ProviderAccountAction, ProviderAccountResult } from "@shared/types/provider/account.types";
import type { AcpProviderKind } from "@shared/types/provider/providerKind.types";
import { nativeCapabilities } from "@main/execution/providerCapabilities";
import { questionGuidance } from "@main/execution/questionGuidance";
import { awaitAcpBackgroundContinuation } from "./backgroundContinuation";
import { openAcpConnection, withAcpCancellableTimeout } from "./connection";
import { createLoginAttempts } from "@main/execution/loginAttempts";
import { acpFailure, isAcpAgentResponse, isAcpAuthRequired } from "./errors";
import { acpApprovalDetails, acpApprovalOptions, acpPlanSteps, acpStreamText, acpTurnOutcome, applyAcpToolUpdate, isAcpDaemonTool } from "./normalize";
import { ACP_ALLOW_AND_AUTO, acpAutoSwitchTarget, acpControlChanges, acpControlPlan } from "./sessionControls";
import { AcpRequests } from "./requests";
import { cursorQuestionAnswer, cursorQuestions } from "./cursorQuestions";
import { mapAcpElicitation } from "./elicitation";
import { createAcpExternalSessions } from "./externalSessions";
import { handleAcpReadTextFile, handleAcpWriteTextFile } from "./filesystem";
import { AcpTerminalManager } from "./terminals";
import { z } from "zod";
import { acpCompactionMilestoneText, acpConfigOptionControlDelta, acpContextReading, acpModeControlDelta, applyAcpCompactionSummaryChunk, applyAcpCompactionUpdate, normalizeAcpAvailableCommands, normalizeAcpTitle, supportsAcpFork, supportsAcpSetTitle } from "./sessionUpdates";
import type { CursorQuestionOutcome, CursorQuestionRequest } from "@main/types/execution/cursorQuestions.types";
import type { CumulativeSpendMeter } from "@main/types/execution/turnSpend.types";
import { createCumulativeSpendMeter } from "@main/providers/turnSpend";

const DEFAULT_REQUEST_LIFETIME_MS = 30 * 60_000;
const DEFAULT_SETUP_TIMEOUT_MS = 30_000;
const DEFAULT_IDLE_CLOSE_MS = 5 * 60_000;
const LOGIN_REJECTION_WINDOW_MS = 3_000;
const MAX_CACHED_SESSION_METADATA = 64;
type StreamKind = "message" | "reasoning";

/** Drives any Agent Client Protocol agent through Nora's provider contract; one agent process serves every session. */
export class AcpAdapter implements ExecutionProvider {
  readonly kind: AcpProviderKind;
  readonly instanceId: string;
  readonly externalSessions: ExternalSessionReader;
  private live: Promise<AcpLiveConnection> | null = null;
  private readonly logins = createLoginAttempts();
  private idleCloseTimer: ReturnType<typeof setTimeout> | null = null;
  private resumable: boolean | null = null;
  private forkable: boolean | null = null;
  private supportsAdditionalDirs: boolean | null = null;
  private readonly bySession = new Map<string, AcpTurn>();
  private readonly byAttempt = new Map<string, AcpTurn>();
  private readonly loadCaptures = new Map<string, SessionUpdate[]>();
  private readonly availableCommandsBySession = new Map<string, readonly AcpAvailableCommand[]>();
  private readonly lastAgentTitle = new Map<string, string>();
  /** ACP reports one running cost per session, so turn shares are split against it across turns. */
  private readonly spendBySession = new Map<string, CumulativeSpendMeter>();
  private readonly itemJsonCache = new WeakMap<TimelineItem, string>();
  private readonly requests: AcpRequests;
  private readonly terminals: AcpTerminalManager;

  constructor(private readonly options: AcpOptions) {
    this.kind = options.kind;
    this.instanceId = options.instanceId;
    this.requests = new AcpRequests(options.now, options.requestLifetimeMs ?? DEFAULT_REQUEST_LIFETIME_MS);
    this.terminals = new AcpTerminalManager({
      onOutput: (sessionId, terminalId) => this.onTerminalOutputUpdated(sessionId, terminalId)
    });
    this.externalSessions = createAcpExternalSessions({
      kind: options.kind,
      instanceId: options.instanceId,
      label: options.label,
      now: options.now,
      connect: () => this.connect(),
      requestWithTimeout: (start, message) => this.requestTimeout(start, message),
      captureLoadUpdates: (sessionId, load) => this.captureLoadUpdates(sessionId, load)
    });
  }

  /** Every ACP agent can ask structured questions: Nora advertises form elicitation, and Cursor adds its question extension. Resume and fork follow the agent handshake. */
  get capabilities(): ProviderCapabilities {
    return { ...nativeCapabilities, readOnlyCommands: false, questions: true, steering: false, turnChanges: false, contextUsage: true,
      resume: this.resumable ?? true, fork: this.forkable ?? false, additionalDirectories: this.supportsAdditionalDirs ?? false };
  }

  /** Forks an existing ACP session via `session/fork` when the agent advertises `sessionCapabilities.fork`. */
  async forkSession(conversation: Conversation): Promise<{ nativeConversationId: string } | null> {
    const sourceSessionId = conversation.nativeConversationId;
    if (!sourceSessionId) return null;
    const live = await this.connect();
    if (!supportsAcpFork(live.init.agentCapabilities)) return null;
    const additionalDirectories = live.init.agentCapabilities?.sessionCapabilities?.additionalDirectories
      ? normalizeAdditionalDirectories(conversation.additionalDirectories, conversation.workspace.path)
      : [];
    const raw = await this.requestTimeout(
      (opts) => live.agent.request("session/fork", { sessionId: sourceSessionId, cwd: conversation.workspace.path, mcpServers: [],
        ...(additionalDirectories.length ? { additionalDirectories } : {}) }, opts),
      `${this.options.label} did not fork the session`
    );
    const parsed = z.object({ sessionId: z.string().min(1) }).safeParse(raw);
    if (!parsed.success) throw new Error(`${this.options.label} returned an invalid forked session response`);
    return { nativeConversationId: parsed.data.sessionId };
  }

  /** Latest slash commands advertised for `sessionId` via `available_commands_update`. */
  availableCommands(sessionId: string): readonly AcpAvailableCommand[] {
    return this.availableCommandsBySession.get(sessionId) ?? [];
  }

  /** Pushes a Nora thread title rename to the ACP agent when it advertises `session/set_title`. */
  async setTitle(sessionId: string, title: string): Promise<void> {
    const normalized = normalizeAcpTitle(title);
    if (!normalized || this.lastAgentTitle.get(sessionId) === normalized) return;
    if (!this.live) return;
    const live = await this.live.catch(() => null);
    if (!live || !supportsAcpSetTitle(live.init.agentCapabilities)) return;
    this.lastAgentTitle.set(sessionId, normalized);
    await this.requestTimeout(
      (requestOptions) => live.agent.request("session/set_title", { sessionId, title: normalized }, requestOptions),
      `${this.options.label} did not update the session title`
    ).catch(() => {});
  }

  private clearIdleClose(): void {
    if (this.idleCloseTimer !== null) {
      clearTimeout(this.idleCloseTimer);
      this.idleCloseTimer = null;
    }
  }

  private scheduleIdleClose(): void {
    this.clearIdleClose();
    const idleCloseMs = this.options.idleCloseMs ?? DEFAULT_IDLE_CLOSE_MS;
    if (!this.live || idleCloseMs <= 0) return;
    if (this.byAttempt.size > 0 || this.bySession.size > 0 || this.loadCaptures.size > 0) return;
    const targetLive = this.live;
    this.idleCloseTimer = setTimeout(() => {
      this.idleCloseTimer = null;
      if (this.live !== targetLive || this.byAttempt.size > 0 || this.bySession.size > 0 || this.loadCaptures.size > 0) return;
      this.live = null;
      this.terminals.releaseAll();
      void targetLive.then((conn) => conn.close(), () => undefined);
    }, idleCloseMs);
    this.idleCloseTimer.unref?.();
  }

  private connect(): Promise<AcpLiveConnection> {
    this.clearIdleClose();
    if (!this.live) {
      const pending: Promise<AcpLiveConnection> = openAcpConnection(this.options, {
        onUpdate: (notification) => this.onUpdate(notification),
        onPermission: (request, signal) => this.onPermission(request, signal),
        onElicitation: (request, signal) => this.onElicitation(request, signal),
        onElicitationComplete: (notification) => this.onElicitationComplete(notification),
        onCursorQuestion: (request, signal) => this.onCursorQuestion(request, signal),
        onReadTextFile: (request) => handleAcpReadTextFile(this.requireSessionAccess(request.sessionId), request),
        onWriteTextFile: (request) => handleAcpWriteTextFile(this.requireSessionAccess(request.sessionId), request),
        onTerminalCreate: (request) => this.terminals.create(this.requireSessionAccess(request.sessionId).workspaceRoot, request),
        onTerminalOutput: (request) => Promise.resolve(this.terminals.output(request)),
        onTerminalWaitForExit: (request, signal) => this.terminals.waitForExit(request, signal),
        onTerminalKill: (request) => Promise.resolve(this.terminals.kill(request)),
        onTerminalRelease: (request) => Promise.resolve(this.terminals.release(request)),
        onExit: () => this.onExit(pending)
      });
      this.live = pending;
      pending.then((live) => {
        const capabilities = live.init.agentCapabilities;
        this.resumable = Boolean(capabilities?.loadSession || capabilities?.sessionCapabilities?.resume);
        this.forkable = supportsAcpFork(capabilities);
        this.supportsAdditionalDirs = Boolean(capabilities?.sessionCapabilities?.additionalDirectories);
        this.scheduleIdleClose();
      }, () => { if (this.live === pending) this.live = null; });
    }
    return this.live;
  }

  private requireSessionAccess(sessionId: string): { workspaceRoot: string; additionalDirectories?: readonly string[]; readOnly: boolean } {
    const turn = this.bySession.get(sessionId);
    if (!turn) throw RequestError.invalidParams(undefined, "Unknown or inactive session");
    const { workspace, additionalDirectories } = turn.execution.snapshot.conversation;
    return { workspaceRoot: workspace.path, ...(additionalDirectories?.length ? { additionalDirectories } : {}), readOnly: workspace.access === "read" };
  }

  private onExit(connection: Promise<AcpLiveConnection>): void {
    if (this.live === connection) {
      this.live = null;
      this.clearIdleClose();
    }
    this.loadCaptures.clear();
    this.availableCommandsBySession.clear();
    this.lastAgentTitle.clear();
    this.terminals.releaseAll();
    this.requests.cancel();
  }

  private requestTimeout<T>(start: (options: SendRequestOptions) => Promise<T>, message: string, signal?: AbortSignal): Promise<T> {
    return withAcpCancellableTimeout(start, this.options.setupTimeoutMs ?? DEFAULT_SETUP_TIMEOUT_MS, message, signal);
  }

  private async captureLoadUpdates(sessionId: string, load: () => Promise<void>): Promise<SessionUpdate[]> {
    const updates: SessionUpdate[] = [];
    this.loadCaptures.set(sessionId, updates);
    try {
      await load();
    } finally {
      if (this.loadCaptures.get(sessionId) === updates) this.loadCaptures.delete(sessionId);
    }
    return updates;
  }

  async catalog(workspace: WorkspaceRef): Promise<ProviderCatalogResult> {
    return this.readCatalog(workspace.path);
  }

  /** Models and modes are per-session in ACP, so discovery opens a probe session that never receives a prompt. */
  private async readCatalog(cwd: string): Promise<ProviderCatalogResult> {
    const available = (setup: AcpSessionSetup, authentication: "required" | "present" | "unknown"): ProviderCatalogResult => ({ status: "available",
      catalog: { kind: this.kind, instanceId: this.instanceId, capabilities: this.capabilities, ...acpControlPlan(setup, this.options.label), authentication } });
    try {
      const live = await this.connect();
      try {
        const session = await this.requestTimeout((opts) => live.agent.request(methods.agent.session.new, { cwd, mcpServers: [] }, opts), `${this.options.label} did not open a session`);
        void this.closeProbe(live, session.sessionId);
        return available(session, "present");
      } catch (error) {
        if (isAcpAuthRequired(error)) return available({}, "required");
        throw error;
      }
    } catch {
      return { status: "unavailable", failure: { code: "provider", message: `${this.options.label} discovery is unavailable; check that it is installed and configured`, retryable: true } };
    }
  }

  private async closeProbe(live: AcpLiveConnection, sessionId: string): Promise<void> {
    if (!live.init.agentCapabilities?.sessionCapabilities?.close) return;
    await live.agent.request(methods.agent.session.close, { sessionId }).catch(() => {});
  }

  async account(action: ProviderAccountAction): Promise<ProviderAccountResult> {
    let live: AcpLiveConnection;
    try { live = await this.connect(); }
    catch { return { kind: "unavailable", message: `${this.options.label} could not be started. Check that it is installed, then refresh.` }; }
    if (action.kind === "login") {
      const method = live.init.authMethods?.find((entry) => !("type" in entry) || entry.type !== "terminal");
      if (!method) return { kind: "unavailable", message: `Sign in to ${this.options.label} using its own command-line sign-in, then refresh.` };
      // Agent-handled sign-in completes outside Nora (usually in a browser), so it is not awaited; the client re-reads the
      // account until it changes. A quick rejection (e.g. an unsupported account type) is reported instead of waiting.
      const authentication = live.agent.request(methods.agent.authenticate, { methodId: method.id }).then(() => null, (error: unknown) => error);
      this.logins.begin(authentication.then((error) => error === null));
      const early = await Promise.race([authentication, new Promise<"pending">((resolve) => { setTimeout(() => resolve("pending"), LOGIN_REJECTION_WINDOW_MS).unref(); })]);
      if (early === "pending" || early === null) return { kind: "login-started" };
      return { kind: "unavailable", message: early instanceof Error && early.message ? `${this.options.label} sign-in failed: ${early.message.slice(0, 300)}` : `${this.options.label} sign-in failed. Sign in using its own command-line sign-in, then refresh.` };
    }
    const state = this.logins.state();
    const login = state ? { login: state } : {};
    try {
      const session = await this.requestTimeout((opts) => live.agent.request(methods.agent.session.new, { cwd: homedir(), mcpServers: [] }, opts), `${this.options.label} did not open a session`);
      void this.closeProbe(live, session.sessionId);
      return { kind: "account", account: { state: "signed-in", method: live.init.agentInfo?.title ?? this.options.label, label: null }, loginMethods: [], ...login };
    } catch (error) {
      if (isAcpAuthRequired(error)) return { kind: "account", account: { state: "signed-out" }, loginMethods: [], ...login };
      return { kind: "unavailable", message: `${this.options.label}'s account could not be read. Check its configuration, then refresh.` };
    }
  }

  async start(execution: ProviderExecution, emit: EmitProviderUpdate, canStart?: () => boolean): Promise<void> {
    const { run, snapshot } = execution;
    const { model, reasoning, permissionPolicy } = snapshot.conversation.provider;
    const turn: AcpTurn = { execution, emit, sessionId: null, live: null, setup: null, items: new Map(), message: null, reasoning: null, streams: 0, cancelled: false, prompting: false,
      controls: { model, reasoning, permissionPolicy }, compactions: new Map(), lastContextJson: null, terminalTools: new Map(),
      setupAbort: new AbortController(), promptAbort: new AbortController(),
      daemonToolIds: new Set(), liveToolIds: new Set(), liveHistory: [], cancelContinuation: null };
    this.byAttempt.set(run.attemptId, turn);
    try {
      await this.run(turn, canStart);
    } finally {
      if (turn.sessionId) this.terminals.releaseSession(turn.sessionId);
      if (turn.sessionId && this.bySession.get(turn.sessionId) === turn) this.bySession.delete(turn.sessionId);
      this.byAttempt.delete(run.attemptId);
      this.requests.cancel(run.attemptId);
      while (this.availableCommandsBySession.size > MAX_CACHED_SESSION_METADATA) {
        const oldest = this.availableCommandsBySession.keys().next().value;
        if (oldest === undefined) break;
        this.availableCommandsBySession.delete(oldest);
      }
      while (this.lastAgentTitle.size > MAX_CACHED_SESSION_METADATA) {
        const oldest = this.lastAgentTitle.keys().next().value;
        if (oldest === undefined) break;
        this.lastAgentTitle.delete(oldest);
      }
      while (this.spendBySession.size > MAX_CACHED_SESSION_METADATA) {
        const oldest = this.spendBySession.keys().next().value;
        if (oldest === undefined) break;
        this.spendBySession.delete(oldest);
      }
      this.scheduleIdleClose();
    }
  }

  private async run(turn: AcpTurn, canStart?: () => boolean): Promise<void> {
    const { execution, emit } = turn;
    const { snapshot, run } = execution;
    const base = { conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId };
    const fail = (eventId: string, failure: ExecutionFailure): void => emit({ ...base, eventId, kind: "finished", status: "failed", usage: null, failure });
    const label = this.options.label;
    // ACP agents own their process tools; the protocol cannot impose a filesystem sandbox on them.
    if (snapshot.conversation.workspace.access === "read" && !this.capabilities.readOnlyCommands) {
      fail("read-only-unsupported", { code: "unsupported", message: `${label} cannot enforce read-only execution through ACP. Choose a runtime with read-only command support, or a write worker in an isolated worktree.`, retryable: false });
      return;
    }
    const cwd = snapshot.conversation.workspace.path;
    const runContext = await optionalRunContext(this.options.runContext, snapshot.conversation);
    let guidance: string | undefined;
    let live: AcpLiveConnection | null = null;
    let sessionId: string;
    let setup: AcpSessionSetup;
    let mcpServers: McpServer[] = [];
    let promptGuidance = false;
    // Nothing has been prompted during setup, so every failure here is a definite, retryable failure.
    try {
      const connection = await this.connect();
      live = connection;
      const capabilities = connection.init.agentCapabilities;
      mcpServers = acpMcpServers(runMcpServers(runContext), capabilities);
      // A workflow stage reports its outcome through Nora's server; without it the stage could never finish.
      if (snapshot.conversation.source?.kind === "workflow" && !snapshot.conversation.parentId && !hasNoraToolServer(mcpServers)) {
        fail("workflow-mcp-unavailable", { code: "provider", message: `${label} cannot run this workflow stage because Nora's workflow reporting tools are unavailable; retry`, retryable: true });
        return;
      }
      guidance = questionGuidance(runContext.tools?.questionTool ?? "acp-elicitation",
        runSessionGuidance(conversationGuidance(snapshot.conversation), runContext, mcpServers));
      const additionalDirectories = capabilities?.sessionCapabilities?.additionalDirectories
        ? normalizeAdditionalDirectories(snapshot.conversation.additionalDirectories, cwd)
        : [];
      const extraDirsField = additionalDirectories.length ? { additionalDirectories } : {};
      const existing = snapshot.conversation.nativeConversationId;
      if (existing) {
        sessionId = existing;
        if (capabilities?.sessionCapabilities?.resume) {
          setup = await this.requestTimeout((opts) => connection.agent.request(methods.agent.session.resume, { sessionId, cwd, mcpServers, ...extraDirsField }, opts),
            `${label} did not resume the session`, turn.setupAbort.signal);
        } else if (capabilities?.loadSession) {
          // Replayed history arrives before the turn is registered, so it is not re-recorded.
          setup = await this.requestTimeout((opts) => connection.agent.request(methods.agent.session.load, { sessionId, cwd, mcpServers, ...extraDirsField }, opts),
            `${label} did not load the session`, turn.setupAbort.signal);
        } else {
          fail("unsupported-resume", { code: "unsupported", message: `${label} cannot continue an existing conversation; start a new thread`, retryable: false });
          return;
        }
      } else {
        const request: NewSessionRequest = { cwd, mcpServers, ...extraDirsField,
          ...(guidance && capabilities?.sessionCapabilities?.systemPrompt ? { systemPrompt: { mode: "append", content: [{ type: "text", text: guidance }] } } : {}) };
        const created = await this.requestTimeout((opts) => connection.agent.request(methods.agent.session.new, request, opts),
          `${label} did not open a session`, turn.setupAbort.signal);
        sessionId = created.sessionId;
        this.spendBySession.set(sessionId, createCumulativeSpendMeter(0));
        setup = created;
        promptGuidance = Boolean(guidance) && !capabilities?.sessionCapabilities?.systemPrompt;
      }
    } catch (error) {
      if (turn.cancelled) {
        emit({ ...base, eventId: "finished", kind: "finished", status: "interrupted", failure: null, usage: null });
        return;
      }
      fail("session-unavailable", isAcpAgentResponse(error) ? acpFailure(error, label, live?.recentStderr())
        : { code: "provider", message: `${label} could not start; check that it is installed and configured, then retry`, retryable: true });
      return;
    }
    const controls = acpControlChanges(setup, snapshot.conversation.provider);
    if (!controls.ok) { fail("unsupported-controls", { code: "unsupported", message: controls.message, retryable: false }); return; }
    try {
      for (const change of controls.changes) {
        await this.applyControlChange(live, sessionId, change, turn.setupAbort.signal);
      }
    } catch (error) {
      if (turn.cancelled) {
        emit({ ...base, eventId: "finished", kind: "finished", status: "interrupted", failure: null, usage: null });
        return;
      }
      fail("controls-unavailable", isAcpAgentResponse(error) ? acpFailure(error, label, live.recentStderr())
        : { code: "provider", message: `${label} did not apply the selected model or mode; retry`, retryable: true });
      return;
    }
    emit({ ...base, eventId: "native-binding", kind: "bound", nativeConversationId: sessionId });
    if (turn.cancelled || (canStart && !canStart())) {
      emit({ ...base, eventId: "finished", kind: "finished", status: "interrupted", failure: null, usage: null });
      return;
    }
    turn.sessionId = sessionId;
    // A loaded or resumed session already spent an unknown amount before Nora reattached.
    if (!this.spendBySession.has(sessionId)) this.spendBySession.set(sessionId, createCumulativeSpendMeter(null));
    turn.live = live;
    turn.setup = setup;
    this.bySession.set(sessionId, turn);
    // ACP prompts have no turn id, so the attempt id identifies this native turn.
    emit({ ...base, eventId: "native-start", kind: "started", nativeConversationId: sessionId, nativeTurnId: run.attemptId });
    // Resumed sessions retain their original prompt, which may predate the chat tool.
    const questionHint = snapshot.conversation.nativeConversationId && runContext.tools?.questionTool
      ? "For question mode or selectable options, call Nora's ask_user tool and wait for the answer.\n\n" : "";
    const instruction = instructionWithTurnNotes(questionHint + run.instruction, runContext);
    // Agents that do not declare image support read attached images by path like any other file.
    const input = await buildProviderTurnInput(promptGuidance && guidance ? `${guidance}\n\n${instruction}` : instruction, run, this.options.attachments,
      live.init.agentCapabilities?.promptCapabilities?.image ? encodedImages(this.options.attachments) : noNativeImages);
    const prompt: ContentBlock[] = [...input.images.map((image) => ({ type: "image" as const, ...image })), ...(input.text ? [{ type: "text" as const, text: input.text }] : [])];
    try {
      turn.prompting = true;
      const response = await Promise.race([live.agent.request(methods.agent.session.prompt, { sessionId, prompt }, { cancellationSignal: turn.promptAbort.signal }),
        live.closed.then(() => { throw new Error(`${label} exited during the turn`); })]).finally(() => { turn.prompting = false; });
      this.closeStreams(turn);
      let outcome = acpTurnOutcome(response.stopReason, label);
      const unsettledToolIds = outcome.status === "completed" && !turn.cancelled && live.init.agentCapabilities?.loadSession
        ? this.unsettledBackgroundTools(turn) : [];
      if (unsettledToolIds.length > 0) {
        const continued = await this.continueBackgroundTurn(turn, live, sessionId, cwd, mcpServers, unsettledToolIds);
        if (continued === "disconnected") {
          this.settleTools(turn, "unconfirmed");
          emit({ ...base, eventId: "connection-lost", kind: "disconnected",
            failure: { code: "disconnected", message: `${label} disconnected; the turn's outcome is unconfirmed`, retryable: false } });
          return;
        }
        if (continued === "interrupted") outcome = { status: "interrupted", failure: null };
      }
      this.settleTools(turn, outcome.status === "interrupted" ? "interrupted" : outcome.status === "failed" ? "failed" : "unconfirmed");
      const cost = this.spendBySession.get(sessionId)?.settle();
      emit({ ...base, eventId: "finished", kind: "finished", status: outcome.status, failure: outcome.failure, usage: null, ...(cost ? { cost } : {}) });
    } catch (error) {
      this.closeStreams(turn);
      if (isAcpAgentResponse(error)) {
        this.settleTools(turn, "failed");
        emit({ ...base, eventId: "finished", kind: "finished", status: "failed", failure: acpFailure(error, label, live.recentStderr()), usage: null });
      } else {
        // The prompt may have run; never claim an outcome or resubmit.
        this.settleTools(turn, "unconfirmed");
        emit({ ...base, eventId: "connection-lost", kind: "disconnected",
          failure: { code: "disconnected", message: `${label} disconnected; the turn's outcome is unconfirmed`, retryable: false } });
      }
    }
  }

  private unsettledBackgroundTools(turn: AcpTurn): string[] {
    const { run } = turn.execution;
    const unsettled: string[] = [];
    for (const toolCallId of turn.liveToolIds) {
      if (turn.daemonToolIds.has(toolCallId)) continue;
      const item = turn.items.get(JSON.stringify([run.id, "tool", toolCallId]));
      if (item?.kind === "tool" && item.state === "running") unsettled.push(toolCallId);
    }
    return unsettled;
  }

  private async continueBackgroundTurn(turn: AcpTurn, live: AcpLiveConnection, sessionId: string, cwd: string,
    mcpServers: readonly McpServer[], unsettledToolIds: readonly string[]): Promise<AcpContinuationOutcome> {
    const unsettledSet = new Set(unsettledToolIds);
    let lastAnchorHistoryIndex = -1;
    for (let index = 0; index < turn.liveHistory.length; index++) {
      const entry = turn.liveHistory[index];
      if (entry.kind === "tool" && unsettledSet.has(entry.toolCallId)) lastAnchorHistoryIndex = index;
    }
    const preEndTurnTail = lastAnchorHistoryIndex >= 0 ? turn.liveHistory.slice(lastAnchorHistoryIndex + 1) : [];
    const baseStreamIndex = turn.streams;
    const { run } = turn.execution;
    const label = this.options.label;

    return awaitAcpBackgroundContinuation({
      unsettledToolIds,
      preEndTurnToolIds: turn.liveToolIds,
      preEndTurnTail,
      loadSession: () => this.captureLoadUpdates(sessionId, async () => {
        await this.requestTimeout((opts) => live.agent.request(methods.agent.session.load, { sessionId, cwd, mcpServers: [...mcpServers] }, opts),
          `${label} did not load the session`);
      }),
      applyTool: (update) => this.tool(turn, update, false),
      applyText: (index, kind, text, complete) => {
        const id = JSON.stringify([run.id, kind, baseStreamIndex + index]);
        const createdAt = turn.items.get(id)?.createdAt ?? this.options.now();
        const common = { id, runId: run.id, createdAt, text, complete };
        this.item(turn, kind === "message" ? { ...common, kind: "message", role: "assistant" } : { ...common, kind: "reasoning" });
      },
      applyPlan: (entries) => {
        const id = JSON.stringify([run.id, "plan"]);
        this.item(turn, { id, runId: run.id, createdAt: turn.items.get(id)?.createdAt ?? this.options.now(), kind: "plan", steps: acpPlanSteps(entries) });
      },
      isCancelled: () => turn.cancelled,
      registerCancel: (cancel) => {
        turn.cancelContinuation = cancel;
        return () => { if (turn.cancelContinuation === cancel) turn.cancelContinuation = null; };
      },
      closed: live.closed,
      timing: this.options.continuation
    });
  }

  private onUpdate({ sessionId, update }: SessionNotification): void {
    const capture = this.loadCaptures.get(sessionId);
    if (capture) { capture.push(update); return; }
    if (update.sessionUpdate === "available_commands_update") {
      this.availableCommandsBySession.set(sessionId, normalizeAcpAvailableCommands(update.availableCommands));
      return;
    }
    const turn = this.bySession.get(sessionId);
    if (!turn) return;
    switch (update.sessionUpdate) {
      case "agent_message_chunk": this.stream(turn, "message", acpStreamText(update.content)); break;
      case "agent_thought_chunk": this.stream(turn, "reasoning", acpStreamText(update.content)); break;
      case "tool_call":
      case "tool_call_update": this.closeStreams(turn); this.tool(turn, update); break;
      case "plan": {
        const { run } = turn.execution;
        const id = JSON.stringify([run.id, "plan"]);
        this.item(turn, { id, runId: run.id, createdAt: turn.items.get(id)?.createdAt ?? this.options.now(), kind: "plan", steps: acpPlanSteps(update.entries) });
        break;
      }
      case "usage_update": {
        if (update.cost && turn.sessionId) this.spendBySession.get(turn.sessionId)?.observe(update.cost.amount, update.cost.currency);
        const reading = acpContextReading(update);
        if (!reading) break;
        const serialized = JSON.stringify(reading);
        if (turn.lastContextJson === serialized) break;
        turn.lastContextJson = serialized;
        const { snapshot, run } = turn.execution;
        const eventId = `context:${createHash("sha256").update(serialized).digest("hex").slice(0, 32)}`;
        turn.emit({ kind: "context", eventId, conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId, context: { ...reading, updatedAt: this.options.now() } });
        break;
      }
      case "current_mode_update": {
        const delta = acpModeControlDelta(update, turn.controls);
        if (delta) this.emitControls(turn, delta);
        break;
      }
      case "config_option_update": {
        if (turn.setup) turn.setup = { ...turn.setup, configOptions: update.configOptions };
        const delta = acpConfigOptionControlDelta(update, turn.controls);
        if (delta) this.emitControls(turn, delta);
        break;
      }
      case "session_info_update": {
        const title = normalizeAcpTitle(update.title);
        if (!title) break;
        this.lastAgentTitle.set(sessionId, title);
        const { snapshot, run } = turn.execution;
        const eventId = `title:${createHash("sha256").update(title).digest("hex").slice(0, 32)}`;
        turn.emit({ kind: "title", eventId, conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId, title });
        break;
      }
      case "compaction_update": {
        this.closeStreams(turn);
        const next = applyAcpCompactionUpdate(turn.compactions.get(update.compactionId), update, this.options.now());
        turn.compactions.set(update.compactionId, next);
        const { run } = turn.execution;
        this.item(turn, { id: JSON.stringify([run.id, "compaction", update.compactionId]), runId: run.id, createdAt: next.createdAt, kind: "milestone", text: acpCompactionMilestoneText(next) });
        break;
      }
      case "compaction_summary_chunk": {
        this.closeStreams(turn);
        const next = applyAcpCompactionSummaryChunk(turn.compactions.get(update.compactionId), update, this.options.now());
        turn.compactions.set(update.compactionId, next);
        const { run } = turn.execution;
        this.item(turn, { id: JSON.stringify([run.id, "compaction", update.compactionId]), runId: run.id, createdAt: next.createdAt, kind: "milestone", text: acpCompactionMilestoneText(next) });
        break;
      }
      default: break;
    }
  }

  private emitControls(turn: AcpTurn, delta: AcpControlDelta): void {
    turn.controls = {
      ...turn.controls,
      ...(delta.model !== undefined ? { model: delta.model } : {}),
      ...(delta.reasoning !== undefined ? { reasoning: delta.reasoning } : {}),
      ...(delta.permissionPolicy !== undefined ? { permissionPolicy: delta.permissionPolicy } : {})
    };
    const { snapshot, run } = turn.execution;
    const eventId = `controls:${createHash("sha256").update(JSON.stringify(delta)).digest("hex").slice(0, 32)}`;
    turn.emit({ kind: "controls", eventId, conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId, ...delta });
  }

  private stream(turn: AcpTurn, kind: StreamKind, text: string): void {
    if (!text) return;
    const other: StreamKind = kind === "message" ? "reasoning" : "message";
    if (turn[other]) this.completeStream(turn, other);
    const state: AcpStreamState = turn[kind] ?? { index: turn.streams++, text: "", createdAt: this.options.now() };
    state.text += text;
    turn[kind] = state;
    this.emitStream(turn, kind, state, false);
  }

  private emitStream(turn: AcpTurn, kind: StreamKind, state: AcpStreamState, complete: boolean): void {
    const { run } = turn.execution;
    const common = { id: JSON.stringify([run.id, kind, state.index]), runId: run.id, createdAt: state.createdAt, text: state.text, complete };
    this.item(turn, kind === "message" ? { ...common, kind: "message", role: "assistant" } : { ...common, kind: "reasoning" });
  }

  private completeStream(turn: AcpTurn, kind: StreamKind): void {
    const state = turn[kind];
    if (!state) return;
    turn[kind] = null;
    turn.liveHistory.push({ kind, text: state.text });
    this.emitStream(turn, kind, state, true);
  }

  private closeStreams(turn: AcpTurn): void {
    this.completeStream(turn, "reasoning");
    this.completeStream(turn, "message");
  }

  private tool(turn: AcpTurn, update: ToolCall | ToolCallUpdate, trackLive = true): void {
    if (trackLive) {
      if (isAcpDaemonTool(update)) turn.daemonToolIds.add(update.toolCallId);
      if (!turn.liveToolIds.has(update.toolCallId)) {
        turn.liveToolIds.add(update.toolCallId);
        turn.liveHistory.push({ kind: "tool", toolCallId: update.toolCallId });
      }
    }
    for (const entry of update.content ?? []) {
      if (entry.type === "terminal") turn.terminalTools.set(entry.terminalId, update.toolCallId);
    }
    const { run } = turn.execution;
    const id = JSON.stringify([run.id, "tool", update.toolCallId]);
    const previous = turn.items.get(id);
    const resolveTerminal = turn.sessionId
      ? (terminalId: string): string | null => this.terminals.readOutput(turn.sessionId!, terminalId)
      : undefined;
    const tool = applyAcpToolUpdate(previous?.kind === "tool" ? previous : undefined, update,
      { id, runId: run.id, createdAt: previous?.createdAt ?? this.options.now() }, resolveTerminal);
    if (tool) this.item(turn, tool);
  }

  private onTerminalOutputUpdated(sessionId: string, terminalId: string): void {
    const turn = this.bySession.get(sessionId);
    if (!turn) return;
    const toolCallId = turn.terminalTools.get(terminalId);
    if (!toolCallId) return;
    const id = JSON.stringify([turn.execution.run.id, "tool", toolCallId]);
    const previous = turn.items.get(id);
    if (previous?.kind !== "tool" || previous.state !== "running") return;
    const output = this.terminals.readOutput(sessionId, terminalId);
    if (output && output !== previous.output) this.item(turn, { ...previous, output });
  }

  /** Event ids are content hashes: a repeated identical item is deduplicated, and a changed one never reuses an id. */
  private item(turn: AcpTurn, item: TimelineItem): void {
    const { snapshot, run } = turn.execution;
    const previous = turn.items.get(item.id);
    const serialized = JSON.stringify(item);
    if (previous) {
      const previousSerialized = this.itemJsonCache.get(previous) ?? JSON.stringify(previous);
      if (previousSerialized === serialized) return;
    }
    this.itemJsonCache.set(item, serialized);
    turn.items.set(item.id, item);
    const eventId = `item:${createHash("sha256").update(serialized).digest("hex").slice(0, 32)}`;
    turn.emit({ kind: "item", eventId, conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId, item });
  }

  private settleTools(turn: AcpTurn, state: "unconfirmed" | "failed" | "interrupted"): void {
    for (const item of turn.items.values()) {
      if (item.kind !== "tool" || item.state !== "running") continue;
      const settled: ToolActivity = { ...item, state, details: { ...item.details, category: item.details?.category ?? "other",
        detail: state === "unconfirmed" ? "No final tool result was received." : "The task stopped before this tool finished." } };
      this.item(turn, settled);
    }
  }

  private async applyControlChange(live: AcpLiveConnection, sessionId: string, change: AcpControlChange, signal?: AbortSignal): Promise<void> {
    if (change.kind === "mode") {
      await this.requestTimeout((opts) => live.agent.request(methods.agent.session.setMode, { sessionId, modeId: change.modeId }, opts),
        `${this.options.label} did not change mode`, signal);
    } else {
      await this.requestTimeout((opts) => live.agent.request(methods.agent.session.setConfigOption, { sessionId, configId: change.configId, value: change.value }, opts),
        `${this.options.label} did not apply the selection`, signal);
    }
  }

  private async onPermission(params: RequestPermissionRequest, signal: AbortSignal): Promise<RequestPermissionResponse> {
    const turn = this.bySession.get(params.sessionId);
    if (!turn || turn.cancelled || !params.options.length) return { outcome: { outcome: "cancelled" } };
    this.closeStreams(turn);
    this.tool(turn, params.toolCall);
    const details = acpApprovalDetails(params.toolCall);
    const autoSwitch = acpAutoSwitchTarget(turn.setup, turn.controls.permissionPolicy);
    const allowOnce = autoSwitch ? params.options.find((option) => option.kind === "allow_once") ?? null : null;
    const activeSwitch = autoSwitch && allowOnce && !params.options.some((option) => option.optionId === ACP_ALLOW_AND_AUTO)
      ? { target: autoSwitch, allowOptionId: allowOnce.optionId }
      : null;
    const outcome = await this.requests.wait<AcpPermissionOutcome>(turn, {
      nativeId: params.toolCall.toolCallId,
      kind: "approval",
      title: params.toolCall.title || `Allow ${this.options.label} to continue?`,
      options: acpApprovalOptions(params.options, activeSwitch ? { target: activeSwitch.target, label: this.options.label } : null),
      ...(details ? { details } : {})
    }, signal, { response: { outcome: { outcome: "cancelled" } }, switchTarget: null }, (response) => {
      if (response.kind !== "approval") throw new Error("Unsupported approval response");
      if (activeSwitch && response.optionId === ACP_ALLOW_AND_AUTO) {
        turn.controls = { ...turn.controls, permissionPolicy: activeSwitch.target.policyId };
        return { response: { outcome: { outcome: "selected", optionId: activeSwitch.allowOptionId } }, switchTarget: activeSwitch.target };
      }
      return { response: { outcome: { outcome: "selected", optionId: response.optionId } }, switchTarget: null };
    });
    if (outcome.switchTarget && !turn.cancelled && turn.live) {
      await this.applyControlChange(turn.live, params.sessionId, outcome.switchTarget.change, turn.promptAbort.signal).catch(() => {});
      if (turn.cancelled) return { outcome: { outcome: "cancelled" } };
    }
    return outcome.response;
  }

  private onElicitation(params: CreateElicitationRequest, signal: AbortSignal): Promise<CreateElicitationResponse> {
    const turn = this.elicitationTurn(params);
    if (!turn || turn.cancelled) return Promise.resolve({ action: "cancel" });
    const nativeId = ("elicitationId" in params && typeof params.elicitationId === "string" && params.elicitationId)
      ? `elicitation:${params.elicitationId}`
      : ("toolCallId" in params && typeof params.toolCallId === "string" && params.toolCallId)
        || ("requestId" in params && params.requestId !== undefined ? `elicitation:${String(params.requestId)}` : `elicitation:${turn.execution.run.id}:${Date.now()}`);
    const mapped = mapAcpElicitation(params, nativeId, this.options.label);
    if (!mapped) return Promise.resolve({ action: "decline" });
    this.closeStreams(turn);
    return this.requests.wait<CreateElicitationResponse>(turn, mapped.details, signal, { action: "cancel" }, mapped.toResponse);
  }

  private onElicitationComplete(notification: CompleteElicitationNotification): void {
    if (!notification.elicitationId) return;
    this.requests.resolveByNativeId(`elicitation:${notification.elicitationId}`, { kind: "approval", optionId: "accept" });
  }

  private elicitationTurn(params: CreateElicitationRequest): AcpTurn | undefined {
    if ("sessionId" in params && typeof params.sessionId === "string") {
      return this.bySession.get(params.sessionId);
    }
    const active = [...this.bySession.values()].filter((turn) => turn.prompting);
    return active.length === 1 ? active[0] : undefined;
  }

  private onCursorQuestion(params: CursorQuestionRequest, signal: AbortSignal): Promise<{ outcome: CursorQuestionOutcome }> {
    const turn = this.cursorQuestionTurn(params);
    if (!turn) return Promise.resolve({ outcome: { outcome: "skipped", reason: "The question could not be matched to an active Nora turn." } });
    if (turn.cancelled) return Promise.resolve({ outcome: { outcome: "cancelled" } });
    this.closeStreams(turn);
    return this.requests.wait<{ outcome: CursorQuestionOutcome }>(turn, {
      kind: "question", nativeId: params.toolCallId, title: params.title?.trim() || "Cursor needs input",
      questions: cursorQuestions(params)
    }, signal, { outcome: { outcome: "cancelled" } }, (response) => ({ outcome: cursorQuestionAnswer(params, response) }));
  }

  private cursorQuestionTurn(params: CursorQuestionRequest): AcpTurn | undefined {
    const active = [...this.bySession.values()].filter((turn) => turn.prompting);
    if (params.sessionId) return active.find((turn) => turn.sessionId === params.sessionId);
    // Cursor's extension can omit the session ID. Route by tool ID, or by the sole active prompt.
    const matches = active.filter((turn) => turn.liveToolIds.has(params.toolCallId));
    if (matches.length) return matches.length === 1 ? matches[0] : undefined;
    return active.length === 1 ? active[0] : undefined;
  }

  /** MCP authenticates the work thread. Bind to its current attempt even when other bots share this adapter. */
  chatQuestionFor(conversationId: string): ChatQuestionHandler | undefined {
    const matches = [...this.byAttempt.values()].filter((turn) => turn.execution.snapshot.conversation.id === conversationId);
    if (matches.length !== 1) return undefined;
    const [turn] = matches;
    return async (question, signal) => {
      if (!turn.prompting || turn.cancelled || this.byAttempt.get(turn.execution.run.attemptId) !== turn) return null;
      this.closeStreams(turn);
      return this.requests.wait<string[] | null>(turn, {
        kind: "question", nativeId: "nora:ask_user", title: "Question", questions: [question]
      }, signal, null, (response) => response.kind === "question" ? response.answers[question.id] : null);
    };
  }

  async respond(execution: ProviderExecution, request: RuntimeRequest, response: RequestResponse, emit: EmitProviderUpdate): Promise<void> {
    this.requests.respond(request.id, execution.run.attemptId, response);
    emit({ kind: "request-resolved", eventId: `resolved:${request.id}`, conversationId: execution.snapshot.conversation.id,
      runId: execution.run.id, attemptId: execution.run.attemptId, requestId: request.id });
  }

  /** ACP cancellation: cancel open interactive requests, abort in-flight RPCs with `$/cancel_request`, and send `session/cancel`. */
  async interrupt(execution: ProviderExecution): Promise<void> {
    const turn = this.byAttempt.get(execution.run.attemptId);
    if (!turn) throw new Error(`${this.options.label} owner is not reachable`);
    turn.cancelled = true;
    turn.cancelContinuation?.();
    turn.setupAbort.abort();
    this.requests.cancel(execution.run.attemptId);
    // Before setup finishes there is no session yet; start sees the flag and finishes as interrupted without prompting.
    if (turn.sessionId) {
      await (await this.connect()).agent.notify(methods.agent.session.cancel, { sessionId: turn.sessionId });
      turn.promptAbort.abort();
    }
  }

  async reconcile(execution: ProviderExecution, emit: EmitProviderUpdate): Promise<void> {
    // ACP has no turn ids to prove what a lost prompt did, so the outcome stays unconfirmed and is never resent.
    emit({ kind: "disconnected", eventId: `reconcile:${execution.run.attemptId}`, conversationId: execution.snapshot.conversation.id,
      runId: execution.run.id, attemptId: execution.run.attemptId,
      failure: { code: "uncertain", message: `${this.options.label} turn status cannot be confirmed after owner loss; automatic resubmission is disabled`, retryable: false } });
  }

  async close(): Promise<void> {
    this.clearIdleClose();
    const live = this.live;
    this.live = null;
    this.terminals.releaseAll();
    this.availableCommandsBySession.clear();
    this.lastAgentTitle.clear();
    if (live) (await live.catch(() => null))?.close();
  }
}
