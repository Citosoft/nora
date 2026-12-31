import { codexWithoutUserMcpServers } from "./userMcpServers";
import { inheritsUserMcpConfig, isReadOnlyToolScope, threadToolScope } from "@main/execution/toolScope";
import { codexMcpServersConfig } from "./runMcpServers";
import { instructionWithTurnNotes, optionalRunContext, runMcpServers, runSessionGuidance, workflowReviewMcpServers } from "@main/nora-tools/endpoint";
import { conversationGuidance } from "@shared/conversations/guidance";
import { createCodexExternalSessions } from "./externalSessions";
import { CodexMcpDiscovery } from "./mcp";
import { codexAccount } from "./account";
import type { McpAction, McpResult } from "@shared/types/provider/mcp.types";
import type { SkillsResult } from "@shared/types/provider/skills.types";
import { readCodexSkills } from "./skills";
import { runCodexMcpApp } from "./mcpApps";
import type { ProviderMcpAppAction, ProviderMcpAppResult } from "@main/types/execution/mcpApp.types";
import type { ProviderAccountAction, ProviderAccountResult } from "@shared/types/provider/account.types";
import { spawn } from "node:child_process";
import { commandLaunch } from "@main/helpers/commandLaunch";
import { APP_VERSION } from "@shared/appMeta";
import { z } from "zod";
import type { ExecutionProvider, EmitProviderUpdate, ProviderExecution } from "@main/types/execution/provider.types";
import type { CodexActive, CodexRateLimits, CodexOptions, CodexPendingRequest, CodexUserInput } from "@main/types/execution/codex.types";
import type { JsonValue } from "@main/types/execution/rpc.types";
import type { ContextReading, Conversation, ExecutionFailure, RequestResponse, RuntimeRequest, SubagentActivity, TimelineItem, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";
import { StdioRpc } from "./stdioRpc";
import { CODEX_LOGIN_COMPLETED, createCodexSignIns } from "./signIn";
import { createLoginAttempts } from "@main/execution/loginAttempts";
import { ProviderSignInError } from "@main/execution/signInError";
import type { ProviderSignInOptions } from "@main/types/execution/signIn.types";
import { readCodexModels } from "./catalog";
import { nativeCapabilities } from "@main/execution/providerCapabilities";
import { supportsCodexSteering, steerResultSchema } from "./steering";
import { CodexRpcError } from "./rpcError";
import type { SteeringResult } from "@main/types/execution/steering.types";
import { questionGuidance } from "@main/execution/questionGuidance";
import { codexOutputConfig } from "./outputBudget";
import { initializedSchema, rolloutPathSchema, threadSchema, turnSchema } from "./rpcSchemas";
import { normalizeCodexTool, codexToolState } from "./toolActivity";
import { normalizeCodexSubagents } from "./subagentActivity";
import { nativeItemEnvelopeSchema, terminalInteractionSchema, toolProgressSchema } from "./toolSchemas";
import { normalizeCodexApproval } from "./approvals";
import { CODEX_ALLOW_AND_AUTO_REVIEW, codexAutoReviewPolicy, codexPermissionPolicy } from "./permissionPolicies";
import { codexUsageReset } from "./usageReset";
import { codexContextReading } from "./contextUsage";
import { readRolloutContext, readRolloutTotalUsage } from "./rolloutContext";
import { codexLocalImage } from "./userInput";
import { buildProviderTurnInput } from "@main/execution/turnInput";
import type { MessageAttachments, UserMessageInput } from "@shared/types/conversation/messageAttachments.types";
import { codexTotalUsage, updateCodexTurnUsage, EMPTY_CODEX_USAGE } from "./tokenUsage";
import { CODEX_ELICITATION_METHOD, mapCodexElicitation } from "./elicitation";
import { accountSchema, elicitationSchema, rateLimitsEventSchema, deltaSchema, itemEventSchema, questionSchema, readThreadSchema, reasoningEffortSchema, routingSchema, turnEventSchema, usageEventSchema } from "./nativeSchemas";

/** Structured protocol boundary; capabilities are discovered from the configured runtime. */
export class CodexAdapter implements ExecutionProvider {
  readonly kind = "codex";
  readonly externalSessions;
  readonly instanceId: string;
  private rateLimits: CodexRateLimits | null = null;
  private steeringSupported = false;
  get capabilities() { return { ...nativeCapabilities, readOnlyCommands: true, turnChanges: true, subagentDetails: true, steering: this.steeringSupported, contextUsage: true, compaction: true,
    mcpApps: { toolCalls: true } }; }
  private connection: Promise<StdioRpc> | null = null;
  private idleCloseTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly signIns = createCodexSignIns();
  private readonly logins = createLoginAttempts();
  private mcpDiscovery: CodexMcpDiscovery | null = null;
  private readonly byThread = new Map<string, CodexActive>();
  private readonly byAttempt = new Map<string, CodexActive>();
  private readonly requests = new Map<string, CodexPendingRequest>();

  constructor(private readonly options: CodexOptions) {
    this.instanceId = options.instanceId;
    this.externalSessions = createCodexExternalSessions(this.instanceId, () => this.connect());
  }

  async mcp(workspace: WorkspaceRef | null, action: McpAction): Promise<McpResult> {
    try {
      const rpc = await this.connect();
      this.mcpDiscovery ??= new CodexMcpDiscovery(rpc);
      return await this.mcpDiscovery.request(workspace?.path ?? null, action);
    } catch {
      return { kind: "unavailable", message: "Codex MCP discovery is unavailable; check the configured runtime and refresh." };
    }
  }

  async mcpApp(conversation: Conversation, action: ProviderMcpAppAction): Promise<ProviderMcpAppResult> {
    if (!conversation.nativeConversationId) return { kind: "unavailable", message: "This thread has not started in Codex yet." };
    try {
      return await runCodexMcpApp(await this.connect(), conversation.nativeConversationId, action);
    } catch {
      return { kind: "unavailable", message: "Codex is unavailable; check the configured runtime, then try again." };
    }
  }

  async skills(workspace: WorkspaceRef, refresh: boolean): Promise<SkillsResult> {
    try {
      return await readCodexSkills(await this.connect(), workspace.path, refresh);
    } catch {
      return { kind: "unavailable", message: "Codex skill discovery is unavailable; check the configured runtime and refresh." };
    }
  }

  async account(action: ProviderAccountAction): Promise<ProviderAccountResult> {
    try {
      return await codexAccount(await this.connect(), action, this.logins, this.signIns);
    } catch {
      return { kind: "unavailable", message: action.kind === "login"
        ? "Codex could not start sign-in. Check the configured runtime, then try again."
        : "Codex's account could not be read. Check the configured runtime, then refresh." };
    }
  }

  async signIn(options: ProviderSignInOptions): Promise<void> {
    try {
      const rpc = await this.connect().catch(() => { throw new ProviderSignInError("Codex could not be started on that computer."); });
      await this.signIns.run(rpc, options);
      this.rateLimits = null;
    } finally { this.scheduleIdleClose(); }
  }

  async catalog(_workspace: WorkspaceRef): Promise<ProviderCatalogResult> {
    try {
      const rpc = await this.connect();
      const account = await rpc.request("account/read", { refreshToken: false }, accountSchema);
      const models = await readCodexModels(rpc);
      return { status: "available", catalog: { kind: this.kind, instanceId: this.instanceId, capabilities: this.capabilities,
        models, policies: Object.entries(this.options.policies).map(([id, policy]) => codexPermissionPolicy(id, policy)),
        authentication: account.account || !account.requiresOpenaiAuth ? "present" : "required" } };
    } catch {
      return { status: "unavailable", failure: { code: "provider", message: "Codex model discovery is unavailable; check the configured runtime and authentication", retryable: true } };
    }
  }

  private clearIdleClose(): void {
    if (this.idleCloseTimer !== null) {
      clearTimeout(this.idleCloseTimer);
      this.idleCloseTimer = null;
    }
  }

  private scheduleIdleClose(): void {
    this.clearIdleClose();
    const idleCloseMs = this.options.idleCloseMs ?? 5 * 60_000;
    if (!this.connection || idleCloseMs <= 0) return;
    if (this.byAttempt.size > 0 || this.byThread.size > 0 || this.requests.size > 0) return;
    const targetConnection = this.connection;
    this.idleCloseTimer = setTimeout(() => {
      this.idleCloseTimer = null;
      if (this.connection !== targetConnection || this.byAttempt.size > 0 || this.byThread.size > 0 || this.requests.size > 0 || this.signIns.active()) return;
      this.connection = null;
      this.mcpDiscovery = null;
      void targetConnection.then((rpc) => rpc.close(), () => undefined);
    }, idleCloseMs);
    this.idleCloseTimer.unref?.();
  }

  private connect(): Promise<StdioRpc> {
    this.clearIdleClose();
    if (!this.connection) {
      this.connection = (async () => {
        const launch = commandLaunch(this.options.executable, this.options.arguments ?? ["app-server", "--listen", "stdio://"]);
        const process = spawn(launch.command, launch.args, {
          env: { ...global.process.env, ...this.options.environment }, stdio: "pipe", windowsHide: true, windowsVerbatimArguments: launch.windowsVerbatimArguments
        });
        const rpc = new StdioRpc({ process, onNotification: this.onNotification.bind(this), onRequest: this.onRequest.bind(this), onDisconnect: () => {
          this.clearIdleClose();
          this.connection = null;
          this.mcpDiscovery = null;
          this.rateLimits = null;
          this.steeringSupported = false;
          this.signIns.disconnected();
          for (const active of this.byAttempt.values()) {
            active.rejectReady(new Error("Codex disconnected"));
            this.settleTools(active, "unconfirmed");
            this.emit(active, { kind: "disconnected", failure: { code: "disconnected", message: "Codex disconnected; turn outcome is unconfirmed", retryable: false } });
          }
          for (const request of this.requests.values()) request.reject(new Error("Native request expired"));
          this.requests.clear(); this.byThread.clear(); this.byAttempt.clear();
        } });
        try {
          await rpc.request("initialize", { clientInfo: { name: "nora", title: "Nora", version: APP_VERSION }, capabilities: { experimentalApi: true } }, initializedSchema);
          rpc.notify("initialized", {});
          this.steeringSupported = await supportsCodexSteering(rpc);
          this.scheduleIdleClose();
          return rpc;
        } catch (error) { rpc.close(); throw error; }
      })();
    }
    return this.connection;
  }

  private emit(active: CodexActive, update: Omit<Extract<Parameters<EmitProviderUpdate>[0], { kind: "disconnected" }>, "eventId" | "conversationId" | "runId" | "attemptId">): void {
    active.emit({ ...update, eventId: "connection-lost", conversationId: active.snapshot.conversation.id, runId: active.run.id, attemptId: active.run.attemptId });
  }

  /** Codex input items for a user message: its text, then each attached image as a local file Codex reads itself. */
  private async userInput(text: string, message: MessageAttachments): Promise<CodexUserInput[]> {
    const input = await buildProviderTurnInput(text, message, this.options.attachments, codexLocalImage);
    return [...(input.text ? [{ type: "text" as const, text: input.text }] : []), ...input.images];
  }

  async steer(execution: ProviderExecution, message: UserMessageInput): Promise<SteeringResult> {
    const active = this.byAttempt.get(execution.run.attemptId);
    const threadId = execution.snapshot.conversation.nativeConversationId;
    const turnId = execution.run.nativeTurnId;
    if (!this.steeringSupported || !active || !threadId || !turnId || active.nativeTurnId !== turnId) {
      return { status: "rejected", message: "The active runtime turn is no longer available for steering. The message remains queued." };
    }
    try {
      const rpc = await this.connect();
      const result = await rpc.request("turn/steer", { threadId, expectedTurnId: turnId, input: await this.userInput(message.instruction, message) }, steerResultSchema);
      return result.turnId === turnId ? { status: "accepted" } : { status: "unconfirmed", message: "The runtime returned a different turn ID; steering delivery is unconfirmed." };
    } catch (error) {
      return error instanceof CodexRpcError && [-32600, -32601, -32602].includes(error.code)
        ? { status: "rejected", message: "The runtime rejected steering. The message remains queued." }
        : { status: "unconfirmed", message: "Steering delivery is unconfirmed. This message will not run automatically." };
    }
  }

  async readContext(conversation: Conversation): Promise<ContextReading | null> {
    if (!conversation.nativeConversationId) return null;
    const { thread } = await (await this.connect()).request("thread/read", { threadId: conversation.nativeConversationId, includeTurns: false }, rolloutPathSchema);
    return thread.path ? readRolloutContext(thread.path) : null;
  }

  async start(execution: ProviderExecution, emit: EmitProviderUpdate, canStart?: () => boolean): Promise<void> {
    const { run } = execution;
    let resolveReady: CodexActive["resolveReady"] = () => {};
    let rejectReady: CodexActive["rejectReady"] = () => {};
    const ready = new Promise<string>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
    void ready.catch(() => {});
    const active: CodexActive = { ...execution, emit, items: new Map(), usage: null, usageBaseline: null, nativeThreadId: null, nativeTurnId: null, ready, resolveReady, rejectReady, autoReviewChosen: false };
    this.byAttempt.set(run.attemptId, active);
    try { await this.startTurn(active, canStart); }
    catch (error) {
      active.rejectReady(error instanceof Error ? error : new Error("Codex could not start its turn"));
      if (!active.nativeThreadId) this.byAttempt.delete(run.attemptId);
      throw error;
    }
  }

  private async startTurn(active: CodexActive, canStart?: () => boolean): Promise<void> {
    const { snapshot, run, emit } = active;
    const base = { conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId };
    const fail = (eventId: string, failure: ExecutionFailure): void => {
      emit({ ...base, eventId, kind: "finished", status: "failed", usage: null, failure });
      active.rejectReady(new Error(failure.message));
      this.byAttempt.delete(run.attemptId);
    };
    const policy = this.options.policies[snapshot.conversation.provider.permissionPolicy];
    const effort = reasoningEffortSchema.nullable().safeParse(snapshot.conversation.provider.reasoning);
    if (!policy) {
      fail("unsupported-policy", { code: "unsupported", message: "Configure a supported Codex permission policy before sending", retryable: false });
      return;
    }
    if (!effort.success) {
      fail("unsupported-reasoning", { code: "unsupported", message: "Select a supported Codex reasoning effort", retryable: false });
      return;
    }
    let rpc: StdioRpc;
    try {
      rpc = await this.connect();
      const account = await rpc.request("account/read", { refreshToken: false }, accountSchema);
      if (account.requiresOpenaiAuth && !account.account) {
        fail("authentication-required", { code: "authentication", message: "Sign in to the configured Codex account before sending", retryable: true });
        return;
      }
      if (effort.data) {
        const model = (await readCodexModels(rpc)).find((entry) => entry.id === snapshot.conversation.provider.model);
        if (!model?.reasoningEfforts.includes(effort.data)) {
          fail("unsupported-reasoning", { code: "unsupported", message: "Select a reasoning effort advertised for this Codex model", retryable: false });
          return;
        }
      }
    } catch {
      // No thread/turn instruction has crossed the native boundary during readiness checks.
      fail("readiness-unavailable", { code: "provider", message: "Codex runtime readiness is unavailable; check its configuration and sign-in before retrying", retryable: true });
      return;
    }
    const outputConfig = await codexOutputConfig(rpc, snapshot.conversation.workspace.path, this.options.compactToolOutput?.() ?? false);
    const runContext = await optionalRunContext(this.options.runContext, snapshot.conversation);
    const toolScope = threadToolScope(snapshot.conversation);
    const scopedConfig = inheritsUserMcpConfig(toolScope) ? {} : await codexWithoutUserMcpServers(rpc, snapshot.conversation.workspace.path);
    // Codex cannot drop its shell, so a builder keeps a read-only sandbox and every command asks, which onRequest declines.
    // The reviewer is always sent for a full thread so switching back from auto-review reaches a resumed thread.
    const scopedPolicy = isReadOnlyToolScope(toolScope) ? { sandbox: "read-only", approvalPolicy: "never" } : toolScope === "apps" ? { sandbox: "read-only", approvalPolicy: "untrusted" }
      : { ...policy, approvalsReviewer: policy.approvalsReviewer ?? "user" };
    const mcpServers = isReadOnlyToolScope(toolScope)
      ? snapshot.conversation.source?.kind === "workflow" ? workflowReviewMcpServers(runContext) : []
      : runMcpServers(runContext);
    const params = { model: snapshot.conversation.provider.model, cwd: snapshot.conversation.workspace.path, ...scopedPolicy,
      config: { "features.default_mode_request_user_input": true, ...outputConfig, ...scopedConfig, ...codexMcpServersConfig(mcpServers) },
      developerInstructions: questionGuidance("request_user_input", runSessionGuidance(conversationGuidance(snapshot.conversation), runContext, mcpServers)) };
    const binding = snapshot.conversation.nativeConversationId
      ? await rpc.request("thread/resume", { threadId: snapshot.conversation.nativeConversationId, excludeTurns: true, ...params }, threadSchema)
      : await rpc.request("thread/start", params, threadSchema);
    active.nativeThreadId = binding.thread.id;
    emit({ ...base, eventId: "native-binding", kind: "bound", nativeConversationId: binding.thread.id });
    active.usageBaseline = !snapshot.conversation.nativeConversationId ? { ...EMPTY_CODEX_USAGE }
      : binding.thread.path ? await readRolloutTotalUsage(binding.thread.path).catch(() => null) : null;
    if (canStart && !canStart()) {
      active.rejectReady(new Error("Codex turn was stopped before submission"));
      this.byAttempt.delete(run.attemptId);
      emit({ ...base, eventId: "cancelled-before-start", kind: "finished", status: "interrupted", usage: null, failure: null });
      return;
    }
    const previous = this.byThread.get(binding.thread.id);
    if (previous && previous !== active) this.byAttempt.delete(previous.run.attemptId);
    this.byThread.set(binding.thread.id, active);
    // Compaction runs as its own native turn; `turn/started` and `turn/completed` drive the run like any other.
    if (run.action === "compact") {
      await rpc.request("thread/compact/start", { threadId: binding.thread.id }, z.object({}).passthrough());
      return;
    }
    const turn = await rpc.request("turn/start", { threadId: binding.thread.id,
      input: await this.userInput(instructionWithTurnNotes(run.instruction, runContext), run),
      ...(effort.data ? { effort: effort.data } : {}) }, turnSchema);
    active.nativeTurnId = turn.turn.id;
    active.resolveReady(turn.turn.id);
    emit({ ...base, eventId: "native-start", kind: "started", nativeConversationId: binding.thread.id, nativeTurnId: turn.turn.id });
  }

  private onNotification(method: string, params: JsonValue): void {
    if (method === CODEX_LOGIN_COMPLETED) { this.signIns.completed(params); return; }
    if (method === "account/rateLimits/updated") {
      const parsed = rateLimitsEventSchema.safeParse(params);
      if (parsed.success) this.rateLimits = { ...this.rateLimits, ...parsed.data.rateLimits };
      return;
    }
    const routing = routingSchema.safeParse(params);
    if (!routing.success) return;
    const active = this.byThread.get(routing.data.threadId);
    if (!active) return;
    const base = { conversationId: active.snapshot.conversation.id, runId: active.run.id, attemptId: active.run.attemptId };
    if (method === "serverRequest/resolved") {
      const native = z.object({ requestId: z.union([z.string(), z.number()]) }).parse(params);
      const requestId = JSON.stringify([active.run.id, native.requestId]);
      const pending = this.requests.get(requestId);
      if (pending) { pending.reject(new Error("Native request was resolved elsewhere")); this.requests.delete(requestId); }
      active.emit({ ...base, kind: "request-resolved", eventId: `resolved:${requestId}`, requestId });
      return;
    }
    if (method === "turn/started" || method === "turn/completed") {
      const { threadId, turn } = turnEventSchema.parse(params);
      if (method === "turn/started") {
        active.nativeTurnId = turn.id; active.resolveReady(turn.id);
        active.emit({ ...base, eventId: "native-start", kind: "started", nativeConversationId: threadId, nativeTurnId: turn.id });
      } else if (active.nativeTurnId === turn.id) {
        this.finish(active, turn.id, turn.status, turn.error?.codexErrorInfo);
        for (const [id, pending] of this.requests) {
          if (pending.attemptId === active.run.attemptId) { pending.reject(new Error("Native turn ended")); this.requests.delete(id); }
        }
        this.byThread.delete(threadId); this.byAttempt.delete(active.run.attemptId);
      }
      return;
    }
    if (method === "thread/tokenUsage/updated") {
      const { tokenUsage, turnId } = usageEventSchema.parse(params);
      if (turnId && turnId !== active.nativeTurnId) return;
      const measuredUsage = updateCodexTurnUsage(codexTotalUsage(tokenUsage.total), active.usageBaseline);
      active.usageBaseline = measuredUsage.baseline; active.usage = measuredUsage.usage;
      const context = codexContextReading(tokenUsage);
      if (context) {
        const measured = { ...context, updatedAt: this.options.now() };
        active.emit({ ...base, kind: "context", eventId: `context:${active.nativeTurnId ?? "pending"}:${JSON.stringify(measured)}`, context: measured });
      }
      return;
    }
    if (method === "item/mcpToolCall/progress") {
      const progress = toolProgressSchema.parse(params);
      if (progress.turnId !== active.nativeTurnId) return;
      const id = JSON.stringify([active.run.id, progress.itemId]);
      const previous = active.items.get(id);
      if (previous && (previous.kind !== "tool" || previous.state !== "running")) return;
      const output = previous?.output ? `${previous.output}\n${progress.message}` : progress.message;
      this.item(active, { id, runId: active.run.id, createdAt: previous?.createdAt ?? this.options.now(), kind: "tool", label: "Integration tool",
        state: "running", details: { category: "integration" }, ...previous, output }, `${method}:${progress.itemId}:${output.length}`);
      return;
    }
    if (method === "item/commandExecution/terminalInteraction") {
      const interaction = terminalInteractionSchema.parse(params);
      if (interaction.turnId !== active.nativeTurnId) return;
      const id = JSON.stringify([active.run.id, interaction.itemId]);
      const previous = active.items.get(id);
      if (previous?.kind !== "tool" || previous.state !== "running") return;
      // Terminal input can contain credentials; show the interaction without echoing its contents.
      const output = `${previous.output}${previous.output ? "\n" : ""}[Input sent to command]`;
      this.item(active, { ...previous, output }, `${method}:${interaction.itemId}:${output.length}`);
      return;
    }
    if (method === "item/agentMessage/delta" || method === "item/commandExecution/outputDelta") {
      const delta = deltaSchema.parse(params);
      if (delta.turnId !== active.nativeTurnId) return;
      const id = JSON.stringify([active.run.id, delta.itemId]);
      const old = active.items.get(id);
      const item: TimelineItem = method === "item/agentMessage/delta"
        ? { id, runId: active.run.id, createdAt: old?.createdAt ?? this.options.now(), kind: "message", role: "assistant", complete: false,
          text: (old?.kind === "message" ? old.text : "") + delta.delta }
        : { ...(old?.kind === "tool" ? old : {}), id, runId: active.run.id, createdAt: old?.createdAt ?? this.options.now(), kind: "tool", label: old?.kind === "tool" ? old.label : "Run command", state: "running",
          output: (old?.kind === "tool" ? old.output : "") + delta.delta };
      if (old?.kind === "tool" && old.state !== "running") return;
      this.item(active, item, `${method}:${delta.itemId}:${item.kind === "message" ? item.text.length : item.kind === "tool" ? item.output.length : 0}`);
      return;
    }
    if (method === "item/started" || method === "item/completed") {
      const envelope = nativeItemEnvelopeSchema.safeParse(params);
      if (!envelope.success || envelope.data.turnId !== active.nativeTurnId) return;
      const identity = z.object({ id: z.string() }).safeParse(envelope.data.item);
      if (!identity.success) return;
      const agents = normalizeCodexSubagents(envelope.data.item, { runId: active.run.id, now: this.options.now(), complete: method === "item/completed",
        find: (nativeId) => this.latestSubagent(active, nativeId) });
      for (const agent of agents?.items ?? []) this.item(active, agent, `${method}:${identity.data.id}:${agent.nativeId}:${agent.state}`);
      if (agents?.replacesTool) return;
      const toolId = JSON.stringify([active.run.id, identity.data.id]);
      const previous = active.items.get(toolId) ?? active.snapshot.items.find((item) => item.id === toolId);
      const normalized = normalizeCodexTool(envelope.data.item, { id: toolId, runId: active.run.id,
        createdAt: previous?.createdAt ?? this.options.now() }, method === "item/completed", previous?.kind === "tool" ? previous : undefined);
      if (normalized) {
        if (previous?.kind === "tool" && previous.state !== "running" && normalized.state === "running") return;
        this.item(active, normalized, `${method}:${identity.data.id}`);
        return;
      }
      const parsed = itemEventSchema.safeParse(params);
      // Non-tool records keep their own typed timeline mapping.
      if (!parsed.success || parsed.data.turnId !== active.nativeTurnId) return;
      const native = parsed.data.item;
      const id = JSON.stringify([active.run.id, native.id]);
      const common = { id, runId: active.run.id,
        createdAt: active.items.get(id)?.createdAt ?? active.snapshot.items.find((item) => item.id === id)?.createdAt ?? this.options.now() };
      const complete = method === "item/completed";
      switch (native.type) {
        case "agentMessage": this.item(active, { ...common, kind: "message", role: "assistant", text: native.text, complete }, `${method}:${native.id}`); break;
        case "reasoning": this.item(active, { ...common, kind: "reasoning", text: [...native.summary, ...native.content].join("\n"), complete }, `${method}:${native.id}`); break;
        case "fileChange": {
          this.item(active, { ...common, kind: "changes", paths: native.changes.map((change) => change.path),
            patches: Object.fromEntries(native.changes.map((change) => [change.path, change.diff ?? null])), attribution: "turn" }, `${method}:${native.id}`);
          const activityId = JSON.stringify([active.run.id, native.id, "activity"]);
          this.item(active, { ...common, id: activityId, kind: "tool", label: "Edit files", output: "", state: codexToolState(native.status, complete),
            details: { category: "file", input: native.changes.map((change) => change.path).join("\n"),
              ...(native.changes.some((change) => change.diff) ? { patch: native.changes.map((change) => change.diff ?? "").join("\n") } : {}) } }, `${method}:${native.id}:activity`);
          break;
        }
      }
    }
  }

  private latestSubagent(active: CodexActive, nativeId: string): SubagentActivity | undefined {
    const matches = (item: TimelineItem): item is SubagentActivity => item.kind === "subagent" && item.nativeId === nativeId;
    return [...active.items.values()].filter(matches).at(-1) ?? active.snapshot.items.filter(matches).at(-1);
  }

  private item(active: CodexActive, item: TimelineItem, eventId: string): void {
    active.items.set(item.id, item);
    active.emit({ kind: "item", eventId, conversationId: active.snapshot.conversation.id, runId: active.run.id, attemptId: active.run.attemptId, item });
  }

  private finish(active: CodexActive, id: string, status: string, errorInfo?: JsonValue): void {
    if (!["completed", "failed", "interrupted"].includes(status)) throw new Error("Unsupported native turn outcome");
    this.settleTools(active, status === "interrupted" ? "interrupted" : status === "failed" ? "failed" : "unconfirmed");
    const resetsAt = codexUsageReset(this.rateLimits, this.options.now());
    const failure: ExecutionFailure | null = status !== "failed" ? null
      : errorInfo === "unauthorized" ? { code: "authentication", message: "Sign in to the configured Codex account", retryable: true }
      : errorInfo === "usageLimitExceeded" ? { code: "usage-limit", message: "Codex usage limit reached", retryable: true, ...(resetsAt ? { resetsAt } : {}) }
      : { code: "provider", message: "Codex could not complete this turn", retryable: true };
    active.emit({ eventId: `finished:${id}`, conversationId: active.snapshot.conversation.id, runId: active.run.id, attemptId: active.run.attemptId,
      kind: "finished", status: status === "completed" ? "completed" : status === "failed" ? "failed" : "interrupted", failure, usage: active.usage });
    this.scheduleIdleClose();
  }

  private settleTools(active: CodexActive, state: "unconfirmed" | "failed" | "interrupted"): void {
    for (const item of active.items.values()) {
      if (item.kind === "subagent" && item.state === "running") this.item(active, { ...item, state, progress: state === "unconfirmed"
        ? "The turn ended before this agent reported a result." : "The task stopped before this agent finished." }, `settled:${item.id}:${state}`);
      if (item.kind === "tool" && item.state === "running") this.item(active, { ...item, state,
        details: { ...item.details, category: item.details?.category ?? "other", detail: state === "unconfirmed"
          ? "No final tool result was received." : "The task stopped before this tool finished." } }, `settled:${item.id}:${state}`);
    }
  }

  private async onRequest(nativeId: string | number, method: string, params: JsonValue): Promise<JsonValue> {
    const { threadId } = routingSchema.parse(params);
    const active = this.byThread.get(threadId);
    if (!active) throw new Error("Request has no active owner");
    const requestScope = threadToolScope(active.snapshot.conversation);
    // Read-only and app-builder threads cannot approve edits, unsandboxed commands or MCP tool calls; agent/full threads still ask as usual.
    if (isReadOnlyToolScope(requestScope) || requestScope === "apps") {
      if (method === "item/commandExecution/requestApproval" || method === "item/fileChange/requestApproval") return { decision: "decline" };
      if (method === CODEX_ELICITATION_METHOD) return { action: "decline" };
    }
    const id = JSON.stringify([active.run.id, nativeId]);
    const common = { id, nativeId: JSON.stringify(nativeId), runId: active.run.id, attemptId: active.run.attemptId, status: "pending" as const,
      createdAt: this.options.now(), expiresAt: new Date(Date.parse(this.options.now()) + (this.options.requestLifetimeMs ?? 30 * 60_000)).toISOString() };
    let request: RuntimeRequest;
    let reply: CodexPendingRequest["reply"];
    if (method === "item/tool/requestUserInput") {
      const native = questionSchema.parse(params);
      if (native.turnId !== active.nativeTurnId) throw new Error("Stale question");
      request = { ...common, kind: "question", title: "Codex needs input", questions: native.questions.map((question) => {
        const options = question.options?.map((option) => option.label) ?? [];
        return { id: question.id, text: question.question, options, multiple: false, allowOther: options.length > 0 };
      }) };
      reply = (response) => {
        if (response.kind !== "question") throw new Error("Unsupported question answer");
        return { answers: Object.fromEntries(Object.entries(response.answers).map(([key, answers]) => [key, { answers }])) };
      };
    } else if (method === "item/commandExecution/requestApproval" || method === "item/fileChange/requestApproval") {
      const policy = this.options.policies[active.snapshot.conversation.provider.permissionPolicy];
      const autoReview = policy && !active.autoReviewChosen ? codexAutoReviewPolicy(this.options.policies, policy) : null;
      const normalized = normalizeCodexApproval(method, params, active.nativeTurnId, active.items, active.run.id, autoReview);
      const { decisions } = normalized;
      request = { ...common, kind: "approval", ...normalized.request };
      reply = (response) => {
        const decision = response.kind === "approval" ? decisions[response.optionId] : undefined;
        if (response.kind !== "approval" || decision === undefined) throw new Error("Unsupported approval decision");
        if (response.optionId === CODEX_ALLOW_AND_AUTO_REVIEW) active.autoReviewChosen = true;
        return { decision };
      };
    } else if (method === CODEX_ELICITATION_METHOD) {
      const native = elicitationSchema.parse(params);
      if (native.turnId && native.turnId !== active.nativeTurnId) return { action: "decline" };
      const mapped = mapCodexElicitation(native, common.nativeId);
      if (!mapped) {
        console.warn(`Codex elicitation from "${native.serverName}" declined: unsupported mode "${native.mode}"`);
        return { action: "decline" };
      }
      request = { ...common, ...mapped.details };
      reply = mapped.toResponse;
    } else throw new Error("Unsupported native request");
    return new Promise<JsonValue>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.requests.delete(id);
        try { active.emit({ kind: "request-expired", eventId: `expired:${id}`, conversationId: active.snapshot.conversation.id,
          runId: active.run.id, attemptId: active.run.attemptId, requestId: id }); }
        finally { reject(new Error("Native request expired")); }
      }, this.options.requestLifetimeMs ?? 30 * 60_000);
      timeout.unref();
      this.requests.set(id, { attemptId: active.run.attemptId, reply,
        resolve: (response) => { clearTimeout(timeout); resolve(response); }, reject: (error) => { clearTimeout(timeout); reject(error); } });
      try { active.emit({ kind: "request", eventId: `request:${id}`, conversationId: active.snapshot.conversation.id, runId: active.run.id, attemptId: active.run.attemptId, request }); }
      catch (error) { this.requests.delete(id); clearTimeout(timeout); reject(error); }
    });
  }

  async respond(execution: ProviderExecution, request: RuntimeRequest, response: RequestResponse, emit: EmitProviderUpdate): Promise<void> {
    const pending = this.requests.get(request.id);
    if (!pending || pending.attemptId !== execution.run.attemptId) throw new Error("Native request expired");
    // The reply converter rejects an answer that does not fit the request, leaving it pending for the user to answer again.
    pending.resolve(pending.reply(response)); this.requests.delete(request.id);
    // Resolution is recorded only after serverRequest/resolved, not after writing to stdin.
    void emit;
  }

  async interrupt(execution: ProviderExecution): Promise<void> {
    const active = this.byAttempt.get(execution.run.attemptId);
    const nativeTurnId = active ? await active.ready : execution.run.nativeTurnId;
    const threadId = active?.nativeThreadId ?? execution.snapshot.conversation.nativeConversationId;
    if (!nativeTurnId || !threadId) throw new Error("Native turn is not confirmed");
    await (await this.connect()).request("turn/interrupt", { threadId, turnId: nativeTurnId }, z.object({}));
  }

  async reconcile(execution: ProviderExecution, emit: EmitProviderUpdate): Promise<void> {
    const threadId = execution.snapshot.conversation.nativeConversationId;
    if (!threadId) throw new Error("Native session identity is unknown; submission must not be repeated");
    const rpc = await this.connect();
    const response = await rpc.request("thread/read", { threadId, includeTurns: true }, readThreadSchema);
    const turn = response.thread.turns.find((entry) => entry.id === execution.run.nativeTurnId);
    // Without an exact persisted native turn ID, even a recent turn is not proof of ownership.
    if (!turn) throw new Error("Cannot confirm the submitted native turn");
    if (turn.status === "inProgress") throw new Error("Turn is active in another owner; a read does not reconnect its live requests");
    const active: CodexActive = { ...execution, emit, nativeThreadId: threadId, nativeTurnId: turn.id, items: new Map(), usage: null, usageBaseline: null,
      ready: Promise.resolve(turn.id), resolveReady() {}, rejectReady() {}, autoReviewChosen: false };
    for (const item of turn.items) this.onRecoveredItem(active, threadId, turn.id, item);
    this.finish(active, turn.id, turn.status, turn.error?.codexErrorInfo);
  }
  private onRecoveredItem(active: CodexActive, threadId: string, turnId: string, item: JsonValue): void {
    this.byThread.set(threadId, active);
    try { this.onNotification("item/completed", { threadId, turnId, item }); }
    finally { this.byThread.delete(threadId); }
  }
  async close(): Promise<void> {
    this.clearIdleClose();
    if (this.connection) await (await this.connection).close();
  }
}
