import type { ProviderSignInOptions } from "@main/types/execution/signIn.types";
import { withModelNames } from "@shared/providers/modelName";
import { captureProviderConnection } from "./providerConnection";
import type { ExternalSessionsResult } from "@shared/types/conversation/externalSessions.types";
import { externalTranscriptHistory } from "./externalImport";
import { discoverExternalSessions, readExternalTranscript } from "./externalSessions";
import type { CommandReceipt, ContextUsage, Conversation, ConversationCommand, ProviderBinding, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ConversationEventPage, ConversationHeader, ConversationHistoryPage, ConversationSummary, HistoryQuery, HostShutdownResult, OutputFileContent, OutputFileSize, OutputThread } from "@shared/types/conversation/queries.types";
import type { McpRequest, McpResult } from "@shared/types/provider/mcp.types";
import type { McpAppRequest } from "@shared/types/provider/mcpApp.types";
import type { McpAppHostResult } from "@main/types/execution/mcpApp.types";
import type { SkillsRequest, SkillsResult } from "@shared/types/provider/skills.types";
import type { ProviderAccountRequest, ProviderAccountResult } from "@shared/types/provider/account.types";
import type { ProviderCatalogResult } from "@shared/types/provider/catalog.types";
import type { HostDependencies, HostLifecycle, WorkerGroup } from "@main/types/execution/host.types";
import type { ExecutionProvider } from "@main/types/execution/provider.types";
import type { ExternalSessionReader, SuppliedHistory } from "@main/types/execution/externalSessions.types";
import type { EventSubscription } from "@main/types/execution/engine.types";
import type { FollowUpSteering } from "@main/types/execution/steering.types";
import { startsBotWork } from "./botWork";
import { ConversationEngine } from "./engine";
import { ProviderCatalogCache } from "./catalogCache";
import { EffectWorker } from "./effectWorker";
import { ExecutionOwnership } from "./ownership";
import { ExecutionCommandError } from "./errors";
import { itemOutputFile, readItemOutputFile } from "./itemOutputs";
import { readWorkspaceOutputs } from "./workspaceOutputs";
import { botSnapshotSchema } from "@shared/bots/contracts";
import { findDirectChat } from "@shared/bots/directChats";
import { conversationCommandSchema } from "@shared/conversations/contracts";
import { ConversationNaming } from "./conversationNaming";
import { isActiveRun } from "@shared/conversations/runActivity";
import { IdleCompaction } from "./idleCompaction";
import { DEFAULT_THREAD_PREFERENCES } from "@shared/personalization/threads";
import { IdleSettlement } from "./idleSettlement";
import { prepareProviderTransition } from "./provider-transition/prepare";
import { prepareConversationFork } from "./forkConversation";
import { snapshotBot } from "@shared/bots/snapshot";
import type { BotSnapshot, ChatBotProfile, DirectDescriptor, DirectRequest, GroupDescriptor, GroupRequest } from "@shared/types/bots/bots.types";
import { chatBotFor } from "@shared/bots/noraChat";
import { GROUP_HOP_LIMIT_DEFAULT } from "@shared/bots/contracts";
import { describeMessage } from "@shared/conversations/messageAttachments";
import { boundedControl } from "./boundedControl";

/** The environment owner, independent of Electron windows, views and SSH connections. */
export class ExecutionHost {
  private readonly idleCompaction: IdleCompaction;
  private readonly idleSettlement: IdleSettlement;
  private readonly ownership: ExecutionOwnership;
  private readonly engine: ConversationEngine;
  private readonly worker: EffectWorker;
  private readonly groups: WorkerGroup[] = [
    { kinds: ["start"], controls: false, operations: new Set() },
    { kinds: ["reconcile"], controls: false, operations: new Set() },
    { kinds: ["review"], controls: false, operations: new Set() },
    { kinds: ["undo"], controls: false, operations: new Set() },
    { kinds: ["interrupt"], controls: true, operations: new Set() },
    { kinds: ["respond", "steer"], controls: true, operations: new Set() }
  ];
  private readonly startingAttempts = new Set<string>();
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private lifecycle: HostLifecycle = "idle";
  private scheduled = false;
  private unsubscribe = (): void => {};
  private stopFollowUps = (): void => {};
  private stopBackgroundTasks = (): void => {};
  private shutdownPromise: Promise<HostShutdownResult> | null = null;
  private readonly concurrency: number;
  private readonly naming: ConversationNaming | null;
  private readonly contextReads = new Map<string, Promise<ContextUsage | null>>();
  private readonly catalogCache: ProviderCatalogCache;

  constructor(private readonly deps: HostDependencies) {
    this.concurrency = deps.effectConcurrency ?? 8;
    if (!Number.isSafeInteger(this.concurrency) || this.concurrency < 1) throw new Error("Effect concurrency must be a positive integer");
    this.catalogCache = new ProviderCatalogCache({ cachePath: deps.catalogCachePath, freshTtlMs: deps.catalogCacheTtlMs });
    this.ownership = new ExecutionOwnership({ store: deps.store, owner: deps.owner, isProcessAlive: deps.isProcessAlive });
    this.engine = new ConversationEngine({ store: deps.store, now: deps.now, nextId: deps.nextId,
      assertOwnership: () => this.ownership.assertCurrent(), onEffectsUnblocked: () => this.schedule() });
    this.naming = deps.generateThreadName ? new ConversationNaming({ generate: deps.generateThreadName,
      apply: (id, expected, title) => { if (this.lifecycle === "running" && (deps.threadPreferences?.().automaticTitles ?? true)) this.engine.applyGeneratedTitle(id, expected, title); } }) : null;
    this.worker = new EffectWorker(this.engine, deps.providers, (update) => {
      if (this.lifecycle !== "running" && this.lifecycle !== "stopping") return;
      try { this.engine.accept(update); }
      catch (error) {
        if (error instanceof ExecutionCommandError && (error.code === "invalid" || error.code === "conflict")) {
          this.engine.accept({ conversationId: update.conversationId, runId: update.runId, attemptId: update.attemptId,
            kind: "disconnected", eventId: `invalid-provider-update:${this.deps.nextId()}`,
            failure: { code: "uncertain", message: "The runtime sent conflicting turn information. Check or stop this turn before continuing.", retryable: false } });
        } else this.fault();
      }
    }, deps.workspaces.refresh.bind(deps.workspaces), deps.reviewer, deps.checkpoints,
    { now: deps.now, idleCompactionMode: () => deps.idleCompactionMode?.() ?? "suggest" });
    const dispatchMaintenance = (command: ConversationCommand): void => {
      if (this.lifecycle !== "running") throw new ExecutionCommandError("conflict", "Execution host is stopping");
      this.engine.execute(command); this.schedule();
    };
    this.idleCompaction = new IdleCompaction({ store: deps.store, providers: deps.providers, now: deps.now,
      mode: () => deps.idleCompactionMode?.() ?? "suggest", onError: () => this.fault(),
      dispatch: dispatchMaintenance });
    this.idleSettlement = new IdleSettlement({ store: deps.store, now: deps.now,
      days: () => deps.threadPreferences?.().settleAfterDays ?? null, onError: () => this.fault(),
      dispatch: dispatchMaintenance });
  }

  start(): void {
    if (this.lifecycle === "running") return;
    if (this.lifecycle !== "idle") throw new ExecutionCommandError("conflict", "Execution host cannot restart after shutdown");
    this.ownership.acquire();
    try {
      this.engine.recover();
      this.lifecycle = "running";
      this.stopFollowUps = this.deps.providers.onFollowUp((followUp) => {
        if (this.lifecycle !== "running") return false;
        try { const accepted = this.engine.acceptFollowUp(followUp); this.schedule(); return accepted; }
        catch { this.fault(); return false; }
      });
      this.stopBackgroundTasks = this.deps.providers.onBackgroundTasks((update) => {
        if (this.lifecycle !== "running") return;
        try { this.engine.acceptBackgroundTasks(update); }
        catch { this.fault(); }
      });
      this.unsubscribe = this.engine.subscribe({ after: this.deps.store.cursor(), onEvent: ({ payload }) => {
        if (payload.kind === "run" && payload.run.state !== "starting") this.startingAttempts.delete(payload.run.attemptId);
        // Streamed timeline items and background-task updates never enqueue or unblock effects.
        if (payload.kind !== "item" && payload.kind !== "background-tasks") this.schedule();
      }, onError: () => this.fault() });
      this.schedule();
      this.idleCompaction.start();
      this.idleSettlement.start();
      this.watchdog = setInterval(() => this.checkTurnDeadlines(), 5000);
      this.watchdog.unref();
    } catch (error) { this.ownership.release(); throw error; }
  }

  async execute(input: ConversationCommand, frozenBot?: BotSnapshot): Promise<CommandReceipt> {
    return await this.admit(input, { frozenBot });
  }

  /**
   * Creates a conversation that adopts history an importer supplies (for example from another app whose
   * native session is gone). It has no native session, so it is never resumed and runs nothing.
   */
  async importHistory(input: ConversationCommand, history: SuppliedHistory): Promise<CommandReceipt> {
    if (input.kind !== "create" || input.externalSessionId || input.initialInstruction) {
      throw new ExecutionCommandError("invalid", "Supplied history can only start a new conversation without a native session or instruction");
    }
    return await this.admit(input, { suppliedHistory: history });
  }

  private async admit(input: ConversationCommand, { frozenBot, suppliedHistory }: { frozenBot?: BotSnapshot; suppliedHistory?: SuppliedHistory }): Promise<CommandReceipt> {
    if (this.lifecycle !== "running") throw new ExecutionCommandError("conflict", "Execution host is not accepting instructions");
    let command = conversationCommandSchema.parse(input);
    if (command.kind === "create" && command.parentId && !command.source) {
      const source = this.deps.store.header(command.parentId)?.conversation.source;
      if (source?.kind === "workflow") command = { ...command, source };
    }
    if (frozenBot && (command.kind !== "create" || command.botId !== frozenBot.botId)) {
      throw new ExecutionCommandError("invalid", "A frozen bot belongs to its own new thread.");
    }
    const previous = this.engine.receipt(command);
    if (previous) return previous;
    const botsPaused = this.deps.botsPaused?.() ?? null;
    if (botsPaused !== null && startsBotWork(command, (id) => this.deps.store.header(id)?.conversation)) throw new ExecutionCommandError("invalid", botsPaused);
    if (command.kind === "stop-background-task") {
      const header = this.deps.store.header(command.conversationId);
      if (!header) throw new ExecutionCommandError("missing", "Conversation does not exist");
      const hasTarget = command.taskId
        ? header.backgroundTasks.some((task) => task.id === command.taskId)
        : header.backgroundTasks.length > 0;
      if (hasTarget) {
        const provider = this.deps.providers.resolve(header.conversation.provider.kind, header.conversation.provider.instanceId);
        if (provider.stopBackgroundTask) {
          try {
            await boundedControl(provider.stopBackgroundTask(header.conversation, command.taskId));
          } catch {
            throw new ExecutionCommandError("unavailable", command.taskId
              ? "The background task could not be stopped. Try stopping all background tasks."
              : "Background tasks could not be stopped right now. Try again.");
          }
        }
      }
    }
    if (command.kind === "steer-queued") {
      const conversation = this.deps.store.header(command.conversationId)?.conversation;
      if (!conversation) throw new ExecutionCommandError("missing", "Conversation does not exist");
      const provider = this.deps.providers.resolve(conversation.provider.kind, conversation.provider.instanceId);
      const catalog = await provider.catalog(conversation.workspace);
      if (catalog.status !== "available" || !catalog.catalog.capabilities.steering || !provider.steer) {
        throw new ExecutionCommandError("invalid", "The configured runtime does not support steering");
      }
    }
    const workspace = command.kind === "create" ? await this.deps.workspaces.prepare(command.workspace) : undefined;
    const providerConnection = command.kind === "create"
      ? await captureProviderConnection(this.deps.providers, command.provider, workspace ?? command.workspace, !!command.externalSessionId) : undefined;
    const providerTransition = command.kind === "submit" ? await prepareProviderTransition(command, this.deps) : undefined;
    const fork = command.kind === "fork"
      ? await prepareConversationFork(command, { store: this.deps.store, providers: this.deps.providers, workspaces: this.deps.workspaces, now: this.deps.now })
      : undefined;
    if (this.lifecycle !== "running") throw new ExecutionCommandError("conflict", "Execution host is not accepting instructions");
    if (command.kind === "create") this.deps.providers.resolve(command.provider.kind, command.provider.instanceId);
    const bot = command.kind === "create" && command.botId ? (frozenBot ? botSnapshotSchema.parse(frozenBot) : this.resolveBot(command.workspace.projectId, command.botId)) : undefined;
    const group = command.kind === "create" && command.group ? this.resolveGroup(command.workspace.projectId, command.group) : undefined;
    const direct = command.kind === "create" && command.direct ? this.resolveDirect(command.direct, command.conversationId) : undefined;
    if (command.kind === "set-direct-workspace") this.assertDirectWorkspace(command.conversationId, command.workspaceId);
    if (command.kind === "submit" && command.workspaceId) this.assertDirectWorkspace(command.conversationId, command.workspaceId);
    const role = command.kind === "create" && !bot && !group && !direct ? command.role ?? this.deps.roleForWorkspace?.(command.workspace.projectId) : undefined;
    const previousRuns = command.kind === "submit" && this.naming
      ? this.deps.store.history({ conversationId: command.conversationId, scope: "runs", limit: 1 }) : null;
    const firstInstruction = previousRuns?.scope === "runs" && previousRuns.runs.length === 0;
    const importedHistory = command.kind === "create" && command.externalSessionId && workspace
      ? externalTranscriptHistory(await readExternalTranscript(this.deps.providers.resolve(command.provider.kind, command.provider.instanceId), workspace, command.externalSessionId))
      : suppliedHistory;
    if (this.lifecycle !== "running") throw new ExecutionCommandError("conflict", "Execution host is not accepting instructions");
    const preferences = this.deps.threadPreferences?.() ?? DEFAULT_THREAD_PREFERENCES;
    const owner = command.kind === "submit" ? this.deps.store.header(command.conversationId)?.conversation : null;
    const provider = owner && preferences.followUp === "steer" && !(command.kind === "submit" && command.action)
      ? this.deps.providers.resolve(owner.provider.kind, owner.provider.instanceId) : null;
    const steerFollowUp: FollowUpSteering = preferences.followUp !== "steer" || !owner || (command.kind === "submit" && !!command.action)
      ? "none"
      : provider?.capabilities.steering && provider.steer ? "native" : "force";
    const receipt = this.engine.execute(command, { workspace, role, bot, group, direct, importedHistory, fork, steerFollowUp, providerTransition, providerConnection });
    if (firstInstruction && command.kind === "submit" && preferences.automaticTitles && !command.action) {
      const conversation = this.deps.store.header(command.conversationId)?.conversation;
      // A direct chat keeps its bot's name as its title.
      if (conversation && !conversation.direct) this.naming?.start(command.conversationId, conversation.title, describeMessage(command.instruction, command));
    }
    this.schedule();
    return receipt;
  }
  private resolveBot(workspaceId: string, botId: string): BotSnapshot {
    const bot = this.deps.botForWorkspace?.(workspaceId, botId);
    if (!bot) throw new ExecutionCommandError("invalid", "This bot is no longer available in this workspace. Choose another bot or Nora.");
    return snapshotBot(bot);
  }
  private resolveGroup(workspaceId: string, request: GroupRequest): GroupDescriptor {
    const members = request.botIds.map((botId) => {
      const bot = this.deps.botForWorkspace?.(workspaceId, botId);
      if (!bot) throw new ExecutionCommandError("invalid", "A member of this group is no longer available in this workspace. Choose the members again.");
      return { botId: bot.id, name: bot.name, role: bot.role, avatar: bot.avatar };
    });
    if (request.writer && !request.botIds.includes(request.writer)) throw new ExecutionCommandError("invalid", "The group's writer must be one of its members.");
    if (request.lead && !request.botIds.includes(request.lead)) throw new ExecutionCommandError("invalid", "The group's lead must be one of its members.");
    return { members, writer: request.writer, lead: request.lead, hopLimit: GROUP_HOP_LIMIT_DEFAULT };
  }
  /** One chat per bot: a second create for the same bot is refused while its chat exists, except a retry of the create that made it. */
  /** Direct chats can also be with Nora, which every workspace has. */
  private chatBot(workspaceId: string, botId: string): ChatBotProfile | null {
    return chatBotFor((id, botIdToFind) => this.deps.botForWorkspace?.(id, botIdToFind) ?? null)(workspaceId, botId);
  }
  private resolveDirect(request: DirectRequest, conversationId: string): DirectDescriptor {
    const bot = this.chatBot(request.workspaceId, request.botId);
    if (!bot) throw new ExecutionCommandError("invalid", "This bot is no longer available in this workspace. Choose another bot or Nora.");
    const scope = bot.scope.kind === "workspace" ? { kind: "workspace" as const, workspaceId: bot.scope.workspaceId } : { kind: "global" as const };
    const existing = findDirectChat(this.deps.store.summaries(), bot);
    if (existing && existing.conversation.id !== conversationId) throw new ExecutionCommandError("conflict", `You already have a chat with ${bot.name}. Open it from Bots.`);
    return { botId: bot.id, name: bot.name, role: bot.role, avatar: bot.avatar, scope, workspaceId: request.workspaceId, retiredAt: null };
  }
  private assertDirectWorkspace(conversationId: string, workspaceId: string): void {
    const direct = this.deps.store.header(conversationId)?.conversation.direct;
    if (direct && !this.chatBot(workspaceId, direct.botId)) {
      throw new ExecutionCommandError("invalid", `${direct.name} is not available in that workspace.`);
    }
  }
  header(conversationId: string): ConversationHeader | null { return this.deps.store.header(conversationId); }
  async reference(conversationId: string) {
    if (this.lifecycle !== "running" || !this.deps.writeThreadReference) throw new ExecutionCommandError("unavailable", "Chat references are unavailable on this execution host");
    const snapshot = this.deps.store.snapshot(conversationId);
    if (!snapshot || snapshot.conversation.workspace.environmentId !== this.environmentId) throw new ExecutionCommandError("missing", "This chat is unavailable on its owning execution host");
    return this.deps.writeThreadReference(snapshot, this.deps.now());
  }
  get environmentId(): string { return this.deps.store.environmentId; }
  eventCursor(): number { return this.deps.store.cursor(); }
  conversationHistory(query: HistoryQuery): ConversationHistoryPage { return this.deps.store.history(query); }
  summaries(projectId?: string): ConversationSummary[] {
    return this.deps.store.summaries(projectId);
  }
  history(conversationId: string | undefined, after: number, limit = 100, excludeItems = false): ConversationEventPage {
    if (!Number.isSafeInteger(after) || after < 0 || after > this.deps.store.cursor()) throw new ExecutionCommandError("cursor", "Hydrate a new snapshot before replay");
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) throw new ExecutionCommandError("invalid", "History page size must be between 1 and 200");
    const events = this.deps.store.events(after, limit, conversationId, excludeItems);
    return { schemaVersion: 1, after, nextCursor: events.at(-1)?.cursor ?? after, events };
  }
  subscribe(input: EventSubscription): () => void { return this.engine.subscribe(input); }
  /**
   * Serves an MCP Apps widget for one of this conversation's tool items. The server, resource and arguments come from
   * the stored item, never the caller, so a widget can only reach the server that declared it.
   */
  async mcpApp(request: McpAppRequest): Promise<McpAppHostResult> {
    if (this.lifecycle !== "running" || request.environmentId !== this.environmentId) {
      throw new ExecutionCommandError("environment", "MCP widgets must run on the owning execution host");
    }
    const conversation = this.deps.store.header(request.conversationId)?.conversation;
    if (!conversation) throw new ExecutionCommandError("missing", "Conversation does not exist");
    const item = this.deps.store.item(conversation.id, request.itemId);
    const app = item?.kind === "tool" ? item.details?.app : undefined;
    if (!item || !app) throw new ExecutionCommandError("missing", "This tool call has no widget");
    const provider = this.deps.providers.resolve(conversation.provider.kind, conversation.provider.instanceId);
    const capability = provider.capabilities.mcpApps;
    if (!capability || !provider.mcpApp) return { kind: "unavailable", message: "This runtime can't show MCP widgets." };
    if (request.action.kind === "open") {
      const result = await provider.mcpApp(conversation, { kind: "read-resource", server: app.server, uri: app.resourceUri, itemId: item.id });
      return result.kind === "resource" ? { ...result, toolCalls: capability.toolCalls } : result;
    }
    if (!capability.toolCalls) return { kind: "unavailable", message: "This runtime can't run tool calls from widgets." };
    const result = await provider.mcpApp(conversation, { kind: "call-tool", server: app.server, tool: request.action.tool, arguments: request.action.arguments });
    return result.kind === "resource" ? { kind: "unavailable", message: "The runtime answered a tool call with a widget." } : result;
  }
  /** Reads one of an item's recorded output files for display; paths the item did not record are never read. */
  async outputFile(conversationId: string, itemId: string, filePath: string, size: OutputFileSize): Promise<OutputFileContent | null> {
    const item = this.deps.store.item(conversationId, itemId);
    if (!item) throw new ExecutionCommandError("missing", "This output is unavailable");
    return readItemOutputFile(item, filePath, this.checkoutPath(conversationId), size);
  }
  /** The project's threads with their output-bearing items, for the workspace Library. */
  outputs(projectId: string): OutputThread[] { return readWorkspaceOutputs(this.deps.store, projectId); }
  /** Resolves an output file an item recorded, so it can be opened on this host. */
  outputFilePath(conversationId: string, itemId: string, filePath: string): string {
    const file = itemOutputFile(this.deps.store.item(conversationId, itemId), filePath, this.checkoutPath(conversationId));
    if (!file) throw new ExecutionCommandError("missing", "This file is not one of the thread's outputs");
    return file;
  }
  private checkoutPath(conversationId: string): string { return this.deps.store.header(conversationId)?.conversation.workspace.path ?? ""; }
  /** Measures a thread once when it has no reading; concurrent views share one native read. */
  async context(conversationId: string): Promise<ContextUsage | null> {
    if (this.lifecycle !== "running") throw new ExecutionCommandError("conflict", "Execution host is not running");
    const conversation = this.deps.store.header(conversationId)?.conversation;
    if (!conversation) throw new ExecutionCommandError("missing", "Conversation does not exist");
    if (conversation.context !== undefined) return conversation.context;
    if (!conversation.nativeConversationId) return null;
    const pending = this.contextReads.get(conversationId);
    if (pending) return pending;
    const read = this.measureContext(conversation).finally(() => { this.contextReads.delete(conversationId); });
    this.contextReads.set(conversationId, read);
    return read;
  }
  private async measureContext(conversation: Conversation): Promise<ContextUsage | null> {
    const provider = this.deps.providers.resolve(conversation.provider.kind, conversation.provider.instanceId);
    // Saved history is best effort: an unreadable session simply has no reading until its next turn.
    const reading = provider.capabilities.contextUsage && provider.readContext ? await provider.readContext(conversation).catch(() => null) : null;
    return reading ? this.engine.recordContext(conversation.id, reading) : null;
  }

  async catalog(kind: ProviderBinding["kind"], instanceId: string, selection: WorkspaceRef): Promise<ProviderCatalogResult> {
    const workspace = await this.deps.workspaces.prepare(selection);
    if (this.lifecycle !== "running" || workspace.environmentId !== this.deps.store.environmentId) {
      throw new ExecutionCommandError("environment", "Provider discovery must run on the owning execution host");
    }
    const provider = this.deps.providers.resolve(kind, instanceId);
    return this.catalogCache.get(kind, instanceId, async () => {
      const result = await provider.catalog(workspace);
      return result.status === "available" ? { ...result, catalog: withModelNames(result.catalog) } : result;
    });
  }

  /** Invalidates one provider instance's cached catalog, or all cached catalogs when omitted. */
  invalidateCatalogs(provider?: Pick<ProviderBinding, "kind" | "instanceId">): void {
    if (provider) this.catalogCache.invalidate(provider.kind, provider.instanceId);
    else this.catalogCache.invalidateAll();
  }

  /**
   * The provider's own history reader, for importers that check which native sessions still exist before
   * the folder is a Nora workspace. Unlike `externalSessions`, it includes sessions Nora already adopted.
   */
  externalSessionReader(kind: ProviderBinding["kind"], instanceId: string): ExternalSessionReader | null {
    try {
      return this.deps.providers.resolve(kind, instanceId).externalSessions ?? null;
    } catch {
      return null;
    }
  }

  async externalSessions(kind: ProviderBinding["kind"], instanceId: string, selection: WorkspaceRef): Promise<ExternalSessionsResult> {
    const workspace = await this.deps.workspaces.prepare(selection);
    if (this.lifecycle !== "running") throw new ExecutionCommandError("conflict", "Execution host is not running");
    const provider = this.deps.providers.resolve(kind, instanceId);
    return discoverExternalSessions(provider, workspace, () => this.deps.store.summaries());
  }

  async mcp(request: McpRequest): Promise<McpResult> {
    const workspace = request.workspace ? await this.deps.workspaces.prepare(request.workspace) : null;
    if (this.lifecycle !== "running" || (workspace?.environmentId ?? request.environmentId) !== this.environmentId) {
      throw new ExecutionCommandError("environment", "MCP discovery must run on the owning execution host");
    }
    const provider = this.deps.providers.resolve(request.providerKind, request.instanceId);
    if (!provider.mcp) return { kind: "unavailable", message: "This runtime does not expose MCP connections." };
    const result = await provider.mcp(workspace, request.action);
    // Without a workspace, runtimes resolve from a neutral directory; never present its project config as global.
    return workspace || result.kind !== "servers" ? result
      : { ...result, servers: result.servers.filter((server) => server.scope !== "workspace") };
  }

  async skills(request: SkillsRequest): Promise<SkillsResult> {
    const workspace = await this.deps.workspaces.prepare(request.workspace);
    if (this.lifecycle !== "running" || workspace.environmentId !== this.environmentId) {
      throw new ExecutionCommandError("environment", "Skill discovery must run on the owning execution host");
    }
    const provider = this.deps.providers.resolve(request.providerKind, request.instanceId);
    return provider.skills ? provider.skills(workspace, request.refresh)
      : { kind: "unavailable", message: "This runtime does not report its skills." };
  }

  /** Adds a runtime installed after startup; existing conversations keep the provider they were bound to. */
  adoptProvider(provider: ExecutionProvider): boolean {
    if (this.lifecycle !== "running") return false;
    const adopted = this.deps.providers.adopt(provider);
    if (adopted) this.catalogCache.invalidate(provider.kind, provider.instanceId);
    return adopted;
  }

  /** Resolves a registered provider adapter on this host, or null when unavailable. */
  provider(kind: ProviderBinding["kind"], instanceId: string): ExecutionProvider | null {
    try { return this.deps.providers.resolve(kind, instanceId); }
    catch { return null; }
  }

  async account(request: ProviderAccountRequest): Promise<ProviderAccountResult> {
    if (this.lifecycle !== "running" || request.environmentId !== this.environmentId) {
      throw new ExecutionCommandError("environment", "Provider accounts must be read on the owning execution host");
    }
    const provider = this.deps.providers.resolve(request.providerKind, request.instanceId);
    if (request.action.kind === "login") {
      this.catalogCache.invalidate(request.providerKind, request.instanceId);
    }
    const result = provider.account
      ? await provider.account(request.action)
      : { kind: "unavailable" as const, message: "This runtime does not expose its account." };
    if (result.kind === "account") {
      const authentication = result.account.state === "signed-in" ? "present"
        : result.account.state === "signed-out" ? "required" : "unknown";
      this.catalogCache.updateAccount(request.providerKind, request.instanceId, {
        ...(result.connection !== undefined ? { connection: result.connection } : {}),
        authentication
      });
    }
    return result;
  }

  /** Whether this provider can be signed in from another device. */
  canSignIn(kind: ProviderBinding["kind"], instanceId: string): boolean {
    return this.provider(kind, instanceId)?.signIn !== undefined;
  }

  async signIn(kind: ProviderBinding["kind"], instanceId: string, options: ProviderSignInOptions): Promise<void> {
    const provider = this.provider(kind, instanceId);
    if (this.lifecycle !== "running" || !provider?.signIn) throw new ExecutionCommandError("unavailable", "This provider cannot be signed in from another device");
    try { await provider.signIn(options); }
    finally { this.catalogCache.invalidate(kind, instanceId); }
  }

  private schedule(): void {
    if (this.scheduled || !["running", "stopping"].includes(this.lifecycle)) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      try {
        this.engine.expireRequests();
        const pendingKinds = new Set<string>();
        for (const effect of this.deps.store.unfinishedEffects()) {
          if (effect.status === "pending") pendingKinds.add(effect.action.kind);
        }
        if (!pendingKinds.size) return;
        for (const group of this.groups) {
          if (this.lifecycle !== "running" && !(this.lifecycle === "stopping" && group.controls)) continue;
          if (!group.kinds.some((kind) => pendingKinds.has(kind))) continue;
          const starting = group.kinds.includes("start");
          while ((starting ? this.startingAttempts.size : group.operations.size) < this.concurrency) {
            let attemptId: string | undefined;
            const work = this.worker.beginNextEffect(group.kinds, starting ? (effect) => {
              attemptId = effect.attemptId;
              this.startingAttempts.add(effect.attemptId);
            } : undefined, { expireRequests: false });
            if (!work) break;
            const operation = work.catch(() => this.fault()).finally(() => {
              if (attemptId) this.startingAttempts.delete(attemptId);
              group.operations.delete(operation);
              this.schedule();
            });
            group.operations.add(operation);
          }
        }
      } catch { this.fault(); }
    });
  }

  private checkTurnDeadlines(): void {
    if (this.lifecycle !== "running") return;
    try {
      this.engine.expireRequests();
      const now = Date.parse(this.deps.now());
      for (const { conversation, runs } of this.deps.store.activeStates()) {
        for (const run of runs) {
          const age = now - Date.parse(run.updatedAt);
          const elapsed = now - Date.parse(run.startedAt ?? run.createdAt);
          const stopRequested = run.state === "stopping" || (run.state === "recovering"
            && !!this.deps.store.effect(JSON.stringify([run.attemptId, "interrupt"])));
          const expired = stopRequested ? age >= 15_000
            : run.state === "starting" ? elapsed >= 2 * 60_000
            : run.state === "running" && elapsed >= 60 * 60_000;
          if (!expired) continue;
          this.engine.execute({ kind: "interrupt", commandId: `deadline:${run.attemptId}:${run.state}`, conversationId: conversation.id, runId: run.id });
        }
      }
    } catch { this.fault(); }
  }

  private fault(): void {
    if (this.lifecycle === "faulted" || this.lifecycle === "stopped") return;
    this.lifecycle = "faulted";
    clearInterval(this.watchdog);
    this.idleCompaction.close();
    this.idleSettlement.close();
    this.naming?.close();
    try { this.deps.onFailure({ code: "host", message: "Nora could not maintain durable execution state; execution has been stopped for recovery", retryable: false }); }
    catch { /* An observer cannot prevent provider shutdown. */ }
    void this.deps.providers.close().catch(() => {});
  }

  shutdown(): Promise<HostShutdownResult> {
    if (!this.shutdownPromise) this.shutdownPromise = this.stop();
    return this.shutdownPromise;
  }
  private async stop(): Promise<HostShutdownResult> {
    clearInterval(this.watchdog);
    this.idleCompaction.close();
    this.idleSettlement.close();
    if (this.lifecycle === "idle") { this.lifecycle = "stopped"; this.deps.store.close(); return { unconfirmedRuns: [] }; }
    this.lifecycle = "stopping";
    this.naming?.close();
    const waitController = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<void>((resolve) => { timeout = setTimeout(resolve, this.deps.shutdownGraceMs ?? 10_000); });
    try {
      this.interruptOwnedRuns(); this.schedule();
      await Promise.race([this.waitForSettledRuns(waitController.signal), deadline]);
      await Promise.race([this.deps.providers.close().catch(() => {}), deadline]);
      await Promise.race([Promise.allSettled(this.groups.flatMap((group) => [...group.operations])), deadline]);
      this.interruptOwnedRuns();
      const unconfirmedRuns: HostShutdownResult["unconfirmedRuns"] = [];
      for (const snapshot of this.deps.store.activeStates()) {
        for (const run of snapshot.runs.filter(isActiveRun)) {
          unconfirmedRuns.push({ environmentId: this.deps.store.environmentId, conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId });
          this.engine.accept({ kind: "disconnected", eventId: `shutdown:${this.deps.owner.id}`, conversationId: snapshot.conversation.id,
            runId: run.id, attemptId: run.attemptId, failure: { code: "uncertain", message: "Execution stopped without a confirmed native outcome; reconcile on restart", retryable: false } });
        }
      }
      return { unconfirmedRuns };
    } finally {
      waitController.abort();
      await Promise.race([this.deps.providers.close().catch(() => {}), deadline]);
      clearTimeout(timeout); this.unsubscribe(); this.stopFollowUps(); this.stopBackgroundTasks(); this.lifecycle = "stopped";
      try { this.ownership.release(); } finally { this.deps.store.close(); }
    }
  }
  private interruptOwnedRuns(): void {
    for (const snapshot of this.deps.store.activeStates()) {
      for (const run of snapshot.runs.filter((entry) => isActiveRun(entry) && entry.state !== "recovering" && entry.state !== "stopping")) {
        this.engine.execute({ kind: "interrupt", commandId: `shutdown:${this.deps.owner.id}:${run.id}`, conversationId: snapshot.conversation.id, runId: run.id });
      }
    }
  }
  private waitForSettledRuns(signal: AbortSignal): Promise<void> {
    const settled = (): boolean => this.deps.store.activeStates().every((snapshot) => snapshot.runs.every((run) => !isActiveRun(run) || run.state === "recovering"));
    if (settled()) return Promise.resolve();
    return new Promise((resolve) => {
      const finish = (): void => { unsubscribe(); signal.removeEventListener("abort", finish); resolve(); };
      const unsubscribe = this.engine.subscribe({ after: this.deps.store.cursor(), onEvent: () => {
        if (settled()) finish();
      }, onError: finish });
      signal.addEventListener("abort", finish, { once: true });
    });
  }
}
