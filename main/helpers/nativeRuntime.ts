import { LOCAL_ENVIRONMENT_ID } from "@shared/conversations/environment";
import { installManagedProvider, needsManagedUpdate } from "@main/providers/managed/runtime";
import { createFileSourceReader } from "@main/apps/fileSource";
import { generateThreadName } from "@main/ai/threadNameGenerator";
import { generateBranchName } from "@main/ai/branchNameGenerator";
import { dirname, join } from "node:path";
import { openLocalHost } from "@main/execution/localHost";
import { createExecutionProvider } from "@main/execution/providerFactory";
import { LocalWorkspaceAuthority } from "@main/execution/localWorkspace";
import { createCheckoutInspector } from "@main/execution/workspaceGit";
import { openWorkspaceCatalog } from "@main/personalization/workspaceCatalog";
import { migrateLegacyWorkspaceIds } from "@main/personalization/migrateWorkspaceIds";
import { computeWorkspaceProjectId } from "@main/orchestrator/workspaceTarget";
import { slugify } from "@main/orchestrator/slug";
import { PersonalizationService } from "@main/personalization/service";
import { resolveLocalProject } from "@main/personalization/localProject";
import { discoverNativeProviders } from "@main/helpers/nativeProviderDiscovery";
import { buildProcessEnv } from "@main/processEnv";
import { effectiveRole } from "@shared/personalization/profiles";
import { accountConnectorsForBot, connectorIdsForBot } from "@shared/bots/connectorSelection";
import { findEffectiveBot } from "@shared/bots/catalog";
import { chatBotFor, NORA_CHAT, noraChatModel } from "@shared/bots/noraChat";
import { directWorker } from "@main/bots/direct/worker";
import { resolveNoraBinding } from "@main/bots/direct/binding";
import type { DirectWorkerDeps } from "@main/types/bots/chats.types";
import { createSharedBotLibrary } from "@main/bots/sharedBotLibrary";
import { sendChatIntro } from "@main/bots/direct/intro";
import { buildBotIntroInstruction } from "@shared/bots/intro";
import { buildNoraWelcomeInstruction } from "@shared/bots/noraWelcome";
import { createBotHomeStore } from "@main/bots/home/store";
import { createNoraToolServer } from "@main/nora-tools/server";
import { createDeviceThreadLinks } from "@main/nora-tools/devices/links";
import { createNoraToolOperations } from "@main/nora-tools/operations/index";
import { createRunContext } from "@main/nora-tools/runContext";
import { createConnectorAuthPrompts } from "@main/connectors/authPrompts";
import { createComputerUseAuthPrompts } from "@main/computer-use/authPrompts";
import { createComputerUseAuthStore } from "@main/computer-use/authorizationStore";
import { unavailableComputerUseDriver } from "@main/computer-use/unavailableDriver";
import { createComputerUseService } from "@main/computer-use/service";
import { createObsidianVaultService } from "@main/obsidian/vaultService";
import { conversationIdsFor } from "@main/nora-tools/runContext";
import { createConnectorService } from "@main/connectors/service";
import { openConnectorStore } from "@main/connectors/store";
import { openAppStore } from "@main/apps/appStore";
import { createAppService } from "@main/apps/appService";
import { openTaskImportSourceStore } from "@main/tasks/taskImportSourceStore";
import { createTaskImportSourceService } from "@main/tasks/taskImportSourceService";
import { openSecretStore } from "@main/secrets/store";
import { createExternalSecretResolver } from "@main/secrets/externalResolver";
import { createSecretPrompts } from "@main/secrets/prompts";
import { createSecretService } from "@main/secrets/service";
import { runSecretCommand } from "@main/secrets/command";
import { NORA_TOOL_TIMEOUT_SECONDS } from "@main/nora-tools/endpoint";
import { GroupCoordinator } from "@main/bots/groups/coordinator";
import { createGroupRouter } from "@main/bots/groups/router";
import { DirectCoordinator } from "@main/bots/direct/coordinator";
import { createDirectRouter } from "@main/bots/direct/router";
import { openBotMemoryStore } from "@main/bots/memory/store";
import { createMemoryReviewScheduler } from "@main/bots/memory/review/scheduler";
import { openMemoryReviewLog } from "@main/bots/memory/review/log";
import { openRoutineStore } from "@main/bots/routines/store";
import { createRoutineScheduler } from "@main/bots/routines/scheduler";
import { startChatBranch } from "@main/bots/chats/branch";
import type { ChatBranchRequest } from "@shared/ipc/types/chatBranchGateway.types";
import { generateMemoryReviewStructured, simpleTaskModelLabel } from "@main/ai/simpleTextGeneration";
import { previewDirectContext } from "@main/bots/direct/contextPreview";
import type { DirectContextRequest } from "@shared/ipc/types/directContextGateway.types";
import { randomUUID } from "node:crypto";
import type { BotConversationHost } from "@main/types/bots/conversations.types";
import type { ExecutionHost } from "@main/execution/host";
import { threadPreferences } from "@shared/personalization/threads";
import { restoreWorkspaceSelection } from "@main/helpers/restoreWorkspaceSelection";
import { AcpAdapter } from "@main/providers/acp/adapter";
import { normalizeAcpSlashCommands } from "@main/providers/acp/commands";
import { createClaudeSlashCommands } from "@main/providers/claude/commands";
import { isAcpProviderKind } from "@shared/providers/providerKinds";
import type { SlashCommandEntry, SlashCommandsRequest } from "@shared/types/conversation/slashCommands.types";
import type { NativeInstance } from "@main/types/execution/localHost.types";
import type { NativeRuntimeOptions, NativeRuntime } from "@main/types/native-runtime/runtime.types";
import type { WorkspaceCatalog } from "@main/types/personalization/services.types";

/** One native execution owner; the workspace service continues to own files, Git and manual shells. */
export async function openNativeRuntime(options: NativeRuntimeOptions): Promise<NativeRuntime> {
  const environmentId = LOCAL_ENVIRONMENT_ID;
  const resolveWorkspaceId = (canonicalPath: string): string =>
    computeWorkspaceProjectId({ path: canonicalPath, location: { kind: "local" } }, canonicalPath, slugify);
  await migrateLegacyWorkspaceIds({
    stateDirectory: options.stateDirectory,
    resolvePersonalId: resolveWorkspaceId,
    updateSettings: options.updateSettings
  });
  const inspectCheckout = createCheckoutInspector("git");
  let catalog: WorkspaceCatalog | undefined;
  const authority = new LocalWorkspaceAuthority({ environmentId, inspectCheckout, registrations: () => catalog?.registrations() ?? [] });
  catalog = await openWorkspaceCatalog({ environmentId, indexPath: join(options.stateDirectory, "native-workspaces.json"),
    personalPath: options.personalDirectory, resolveWorkspaceId, authority,
    prepare: (selection) => new LocalWorkspaceAuthority({ environmentId, inspectCheckout,
      registrations: () => [{ projectId: selection.projectId, checkoutId: selection.checkoutId, path: selection.path }] }).prepare(selection) });
  // Admission is explicit and host-owned. SSH projects never get rebound to a local process.
  for (const project of options.projects()) {
    if (project.location?.kind !== "ssh") {
      await restoreWorkspaceSelection(async () => {
        await catalog.bindProject(project.id, project.rootPath, project.name);
      });
    }
  }
  // Declared before the first activation below, which runs while the service is still to be created.
  let personalization: PersonalizationService | undefined;
  const activateWorkspace = async (selectedPath: string): Promise<void> => {
    await options.activateWorkspace(selectedPath);
    const project = options.projects().find((entry) => entry.rootPath === selectedPath && entry.location?.kind !== "ssh");
    if (!project) return;
    await catalog.bindProject(project.id, project.rootPath, project.name);
    await personalization?.syncCheckouts(project.id);
  };
  if (options.readSettings().personalization.defaultRole) {
    await restoreWorkspaceSelection(async () => {
      const personal = await catalog.ensurePersonal();
      if (!options.projects().length) await activateWorkspace(personal.workspace.path);
    });
  }
  const now = (): string => new Date().toISOString();
  const secretStore = openSecretStore({ path: join(options.stateDirectory, "secrets.json"), now, onChanged: options.onSecretVaultChanged, codec: options.secretCodecs.strict({
    unavailable: "Secure storage is unavailable, so the secret was not saved. Unlock or set up your system keychain and try again.",
    locked: "Unlock your system keychain to use saved secrets.",
    unreadable: "A saved secret can no longer be unlocked. Ask for it again with request_secret." }) });
  const externalSecrets = createExternalSecretResolver(() => options.readSettings().externalSecrets, { now });
  const resolveProviderSecret = async (name: string): Promise<string | null> => {
    if (secretStore.has({ name, projectId: null })) {
      return secretStore.values([name], "").get(name) ?? null;
    }
    return externalSecrets.resolve(name, null);
  };
  const instanceStateDir = join(options.stateDirectory, "provider-instances");
  const discovered = await discoverNativeProviders(
    buildProcessEnv(process.env),
    options.readSettings().providerProfiles,
    resolveProviderSecret,
    instanceStateDir
  );
  const instances = discovered.map((entry) => entry.instance);
  const providers = discovered.map((entry) => entry.provider);
  const claudeSlashReaders = new Map<string, (cwd: string) => Promise<SlashCommandEntry[]>>();
  const registerClaudeSlashReader = (instance: NativeInstance): void => {
    if (instance.kind === "claude" && !claudeSlashReaders.has(instance.instanceId)) {
      claudeSlashReaders.set(instance.instanceId, createClaudeSlashCommands(instance.runtime));
    }
  };
  for (const instance of instances) registerClaudeSlashReader(instance);
  const readThreadPreferences = () => threadPreferences(options.readSettings().personalization);
  const bots = createSharedBotLibrary();
  // The tool server and the services it calls reference each other; tools only run after startup finishes.
  let host: ExecutionHost | undefined;
  const started = <T,>(value: T | undefined): T => { if (!value) throw new Error("Nora is still starting. Try again in a moment."); return value; };
  const lazyHost: BotConversationHost = {
    execute: (command) => started(host).execute(command), header: (id) => host?.header(id) ?? null, summaries: () => started(host).summaries(),
    conversationHistory: (query) => started(host).conversationHistory(query), subscribe: (subscription) => started(host).subscribe(subscription),
    eventCursor: () => started(host).eventCursor(), catalog: (kind, instanceId, workspace) => started(host).catalog(kind, instanceId, workspace)
  };
  const memory = openBotMemoryStore(join(options.stateDirectory, "bot-memory.sqlite"), { now: () => new Date().toISOString(), nextId: randomUUID });
  const botHome = createBotHomeStore({
    noraRoot: options.noraRoot ?? dirname(options.stateDirectory),
    onChanged: (botId) => options.onBotHomeChanged?.(botId)
  });
  const secrets = createSecretService({ runCommand: runSecretCommand,
    store: secretStore,
    external: externalSecrets,
    // Lapses a minute before the runtimes' tool-call limit, so the model is told the prompt went unanswered.
    prompts: createSecretPrompts({ nextId: randomUUID, now, timeoutMs: (NORA_TOOL_TIMEOUT_SECONDS - 60) * 1000, onChanged: options.onSecretPromptsChanged }) });
  const botIn = (workspaceId: string, botId: string) => findEffectiveBot(options.readSettings().personalization.bots, workspaceId, bots.list(), botId);
  const sharedBotWorkspacePath = (workspaceId: string, botId: string): string | null => {
    const bot = botIn(workspaceId, botId);
    if (!bot || bot.scope.kind !== "workspace" || bot.scope.storage !== "shared") return null;
    const targetWorkspaceId = bot.scope.workspaceId;
    const workspace = catalog.list().find((entry) => entry.id === targetWorkspaceId);
    return workspace?.workspace.path ?? null;
  };
  // Lapses a minute before the runtimes' tool-call limit, so the model is told the prompt went unanswered.
  const connectorAuthPrompts = createConnectorAuthPrompts({ nextId: randomUUID, now, timeoutMs: (NORA_TOOL_TIMEOUT_SECONDS - 60) * 1000,
    onChanged: options.onConnectorAuthPromptsChanged });
  const connectors = createConnectorService({ store: openConnectorStore({ path: join(options.stateDirectory, "connectors.json"), codec: options.secretCodecs.standard,
    strictCodecs: {
      mail: options.secretCodecs.strict({
        unavailable: "Enable system keychain storage before connecting mail.",
        locked: "Unlock the system keychain to connect mail.",
        unreadable: "Reconnect your mail account to renew its credentials."
      }),
      google: options.secretCodecs.strict({
        unavailable: "Enable system keychain storage before connecting a Google account.",
        locked: "Unlock the system keychain to use your Google connector.",
        unreadable: "Sign in to your Google connector again to renew its credentials."
      })
    } }),
    openExternal: options.openExternal, onChanged: options.onConnectorsChanged, nextId: randomUUID, authPrompts: connectorAuthPrompts,
    ...(options.connectorPolicy ? { policyGate: options.connectorPolicy } : {}),
    connectorIdsForBot: (subject) => connectorIdsForBot(options.readSettings().personalization.bots, bots.list(), subject) });
  const appStore = openAppStore(join(options.stateDirectory, "apps.sqlite"));
  const apps = createAppService({ store: appStore, connectors: connectors.tools, files: createFileSourceReader(), nextId: randomUUID, now, onChanged: options.onAppsChanged, onData: options.onAppData, onBuildStep: options.onAppBuildStep, onAlertsChanged: options.onAppAlertsChanged });
  apps.start();
  const taskImportSourceStore = openTaskImportSourceStore(join(options.stateDirectory, "task-import-sources.json"));
  const taskImportSources = createTaskImportSourceService({
    store: taskImportSourceStore,
    connectors: connectors.tools,
    ...(options.tasks ? { tasks: options.tasks } : {}),
    nextId: randomUUID,
    now,
    onTasksChanged: options.onTasksChanged,
    onChanged: (sources) => options.onTaskImportSourcesChanged?.(sources)
  });
  taskImportSources.start();
  const routineStore = openRoutineStore(join(options.stateDirectory, "bot-routines.sqlite"));
  const routines = createRoutineScheduler({ store: routineStore, host: lazyHost, bot: chatBotFor(botIn),
    startThread: async (workspaceId, botId, workspace, title, threadOptions) => {
      const worker = directWorker({ host: lazyHost, nextId: randomUUID, bot: botIn, noraBinding }, workspaceId, botId);
      if (!worker) throw new Error("The routine's owner is no longer available in its workspace.");
      return worker.start(null, workspace, title, threadOptions);
    }, botHome, connectorTools: connectors.tools, nextId: randomUUID,
    ...(options.botsPaused ? { paused: options.botsPaused } : {}),
    workspaces: () => catalog.list().map((entry) => ({ id: entry.id, name: entry.name, workspace: entry.workspace })),
    onChanged: options.onRoutinesChanged, onError: (error) => console.error("Bot routine failed", error) });
  const computerUsePrompts = createComputerUseAuthPrompts({
    nextId: randomUUID,
    now,
    timeoutMs: (NORA_TOOL_TIMEOUT_SECONDS - 60) * 1000,
    onChanged: (prompts) => options.onComputerUsePromptsChanged?.(prompts)
  });
  const computerUseAuthStore = createComputerUseAuthStore({ now });
  const computerUse = createComputerUseService({
    getSettings: () => options.readSettings().computerUse,
    driver: options.computerUseDriver ?? unavailableComputerUseDriver,
    authStore: computerUseAuthStore,
    prompts: computerUsePrompts,
    conversationIdsFor: (context) => conversationIdsFor(context.conversation, (id) => lazyHost.header(id)?.conversation.parentId ?? null),
    onStatusChanged: (status) => options.onComputerUseStatusChanged?.(status)
  });
  const obsidian = createObsidianVaultService({
    getSettings: () => options.readSettings().obsidian
  });
  const noraTools = createNoraToolServer(createNoraToolOperations({
    chatQuestionFor: ({ id, provider }) => host?.provider(provider.kind, provider.instanceId)?.chatQuestionFor?.(id),
    workerWorkspaces: options.workerWorkspaces,
    ...(options.devices ? { devices: options.devices, deviceThreads: createDeviceThreadLinks(options.stateDirectory) } : {}),
    host: lazyHost, nextId: randomUUID, memory, botHome, secrets, apps, taskImportSources, connectorTools: connectors.tools, connectors, connectorAuthPrompts,
    ...(options.browser ? { browser: options.browser } : {}),
    computerUse,
    obsidian,
    readSettings: options.readSettings, updateSettings: options.updateSettings,
    windowSettings: options.windowSettings, settingsSync: options.settingsSync,
    onSettingsChanged: (settings) => { started(personalization).publish(); options.onSettingsChanged(settings); },
    boot: () => started(personalization).state(),
    saveBot: async (bot, previousScope) => {
      await started(personalization).request({ kind: "save-bot", bot, previousScope, ...(!previousScope ? { seedBootstrap: true } : {}) });
    },
    onTasksChanged: options.onTasksChanged,
    routines: {
      list: (botId) => routines.list(botId),
      create: (input) => routines.create(input),
      update: (id, input) => routines.update(id, input),
      remove: (id) => routines.remove(id)
    },
    ...(options.tasks ? { tasks: options.tasks } : {}),
    ...(options.workflows ? { workflows: options.workflows } : {}),
    ...(options.terminals ? { terminals: options.terminals } : {})
  }), () => personalization?.publish());
  const runContextSource = createRunContext(noraTools, memory, connectors,
    (subject) => accountConnectorsForBot(options.readSettings().personalization.bots, bots.list(), subject),
    (id) => lazyHost.header(id)?.conversation.parentId ?? null,
    { store: botHome, sharedWorkspacePath: sharedBotWorkspacePath },
    obsidian);
  const runContext = runContextSource.resolve;
  await bots.refresh(catalog.list());
  host = await openLocalHost({ runContext, attachments: options.attachments, environmentId, databasePath: join(options.stateDirectory, "execution.sqlite"), gitExecutable: "git", instances,
    idleCompactionMode: () => options.readSettings().personalization.idleCompaction ?? "suggest",
    threadPreferences: readThreadPreferences,
    generateThreadName: (instruction, signal) => generateThreadName(options.readSettings().ai, instruction, signal),
    registrations: () => catalog.registrations(), roleForWorkspace: (id) => effectiveRole(options.readSettings().personalization, id),
    botForWorkspace: botIn, botsPaused: options.botsPaused,
    onFailure: (failure) => console.error(`Native execution: ${failure.message}`) });
  const noraModel = () => noraChatModel(options.readSettings().personalization);
  const noraBinding: DirectWorkerDeps["noraBinding"] = (workspace, previous) => {
    const state = started(personalization).state();
    return resolveNoraBinding({ providers: state.providers, settings: state.personalization, catalog: lazyHost.catalog,
      subagentModel: readThreadPreferences().subagentModel }, workspace, previous);
  };
  host.adoptProvider(new GroupCoordinator({ host: lazyHost, nextId: randomUUID, now, bot: botIn, route: createGroupRouter(() => options.readSettings().ai) }));
  host.adoptProvider(new DirectCoordinator({ host: lazyHost, nextId: randomUUID, now, bot: botIn, noraBinding,
    route: createDirectRouter(() => options.readSettings().ai),
    workspaces: () => catalog.list().map((entry) => ({ id: entry.id, name: entry.name, workspace: entry.workspace })) }));
  const introDeps = () => ({ host: lazyHost, nextId: randomUUID,
    workspaces: () => catalog.list().map((entry) => ({ id: entry.id, name: entry.name, workspace: entry.workspace })) });
  personalization = new PersonalizationService({ read: options.readSettings,
    update: options.updateSettings }, catalog, { environmentId, providers, providerCatalog: lazyHost.catalog, cursor: () => host.eventCursor(),
    installProvider: installManagedProvider,
    refreshProviders: async () => {
      const found = await discoverNativeProviders(
        buildProcessEnv(process.env),
        options.readSettings().providerProfiles,
        resolveProviderSecret,
        instanceStateDir
      );
      started(host).invalidateCatalogs();
      for (const entry of found) {
        registerClaudeSlashReader(entry.instance);
        started(host).adoptProvider(createExecutionProvider(entry.instance, { now, preferences: readThreadPreferences,
          toolOutputDirectory: join(options.stateDirectory, "tool-outputs"), runContext, attachments: options.attachments }));
      }
      return found.map((entry) => entry.provider);
    },
    chooseFolder: options.chooseFolder, openFolder: options.openFolder, activateWorkspace, bots, botHome, noraToolsRunning: noraTools.running,
    botsPaused: options.botsPaused,
    createRoutines: (inputs) => { routines.createMany(inputs); },
    onBotCreated: (bot, workspace) => {
      void sendChatIntro(introDeps(), bot, buildBotIntroInstruction(bot.name, bot.role), workspace)
        .catch((error) => console.error(`Bot intro failed for ${bot.id}`, error));
    },
    welcomeNora: (workspace) => {
      void sendChatIntro(introDeps(), NORA_CHAT, buildNoraWelcomeInstruction(), workspace)
        .catch((error) => console.error("Nora welcome failed", error));
    },
    projectCheckouts: options.projectCheckouts,
    resolveProject: (id) => resolveLocalProject(options.projects(), id) });
  const memoryReviewLog = openMemoryReviewLog(join(options.stateDirectory, "memory-reviews.sqlite"), { nextId: randomUUID, now: () => new Date() });
  const memoryReview = createMemoryReviewScheduler({ host: lazyHost, memory, botHome, log: memoryReviewLog,
    generate: (request) => generateMemoryReviewStructured(options.readSettings().ai, request),
    source: () => { const { provider, runtimeModel } = options.readSettings().ai.memoryReview; return { provider, model: runtimeModel }; },
    enabled: () => readThreadPreferences().automaticMemory,
    onError: (error) => console.error("Background memory review failed", error) });
  memoryReview.start();
  routines.start();
  const chatWorkspaces = () => catalog.list().map((entry) => ({ id: entry.id, name: entry.name, workspace: entry.workspace }));
  const nameBranch = (message: string) => generateBranchName(options.readSettings().ai, message);
  const startBranch = (request: ChatBranchRequest) => startChatBranch({ host: lazyHost, nextId: randomUUID, bot: botIn, noraBinding, workspaces: chatWorkspaces, name: nameBranch }, request);
  const previewContext = (request: DirectContextRequest) => previewDirectContext({ host: lazyHost, bot: botIn, noraModel, workspaces: chatWorkspaces, now,
    runContext: runContextSource.preview, routerModel: () => simpleTaskModelLabel(options.readSettings().ai) }, request);
  const setup = personalization;
  for (const provider of ["claude", "codex"] as const) {
    if (providers.some((entry) => entry.kind === provider)) continue;
    void needsManagedUpdate(provider).then(async (needed) => {
      if (needed) await setup.request({ kind: "install-provider", provider });
    }).catch((error) => console.warn(`Unable to update ${provider}`, error));
  }
  const openedHost = host;
  const listSlashCommands = async (request: SlashCommandsRequest): Promise<SlashCommandEntry[]> => {
    const header = request.conversationId ? openedHost.header(request.conversationId) : null;
    const instanceId = request.instanceId ?? header?.conversation.provider.instanceId ?? "local";
    const workspacePath = header?.conversation.workspace.path ?? request.workspacePath;
    if (request.providerKind === "claude") {
      const reader = claudeSlashReaders.get(instanceId);
      return reader ? reader(workspacePath) : [];
    }
    if (isAcpProviderKind(request.providerKind)) {
      const sessionId = request.nativeConversationId ?? header?.conversation.nativeConversationId ?? null;
      if (!sessionId) return [];
      const provider = openedHost.provider(request.providerKind, instanceId);
      return provider instanceof AcpAdapter ? normalizeAcpSlashCommands(provider.availableCommands(sessionId)) : [];
    }
    return [];
  };
  return { host: openedHost, personalization, catalog, botHome, memory, memoryReviewLog, routines, connectors, connectorAuthPrompts, secrets, apps, taskImportSources, computerUse, obsidian, startBranch, nameBranch, previewDirectContext: previewContext, listSlashCommands,
    async shutdown() { memoryReview.stop(); routines.stop(); taskImportSources.stop(); apps.close(); await computerUse.close(); await options.browser?.closeAllOffscreen(); await openedHost.shutdown(); await noraTools.close(); await connectors.close(); memory.close(); memoryReviewLog.close(); routineStore.close(); appStore.close(); } };
}
