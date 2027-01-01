import type { NoraWorkerWorkspaces } from "@main/types/nora-tools/workerWorkspaces.types";
import type { SecretCodecs } from "@main/types/secretEncryption.types";
import type { TurnAttachmentReader } from "@main/types/execution/turnInput.types";
import type { NoraSettingsOptions } from "@main/types/nora-tools/operations.types";
import type { ProjectSummary } from "@shared/appTypes";
import type { ExecutionHost } from "@main/execution/host";
import type { PersonalizationService } from "@main/personalization/service";
import type { NoraTaskStore, NoraTerminalStore, NoraWorkflowStore } from "@main/types/nora-tools/operations.types";
import type { BotHomeStore } from "@main/types/bots/home.types";
import type { BotMemoryStore } from "@main/types/bots/memory.types";
import type { MemoryReviewLog } from "@main/types/bots/memoryReview.types";
import type { RoutineScheduler } from "@main/types/bots/routines.types";
import type { DirectContextPreview, DirectContextRequest } from "@shared/ipc/types/directContextGateway.types";
import type { ChatBranchRequest } from "@shared/ipc/types/chatBranchGateway.types";
import type { WorkspaceCatalog } from "@main/types/personalization/services.types";
import type { ConnectorService } from "@main/types/connectors/connectors.types";
import type { ConnectorAuthPromptBroker } from "@main/types/connectors/authPrompt.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ConnectorAuthPrompt } from "@shared/types/connectors/authPrompt.types";
import type { NoraDevicePort } from "@main/types/nora-tools/devices.types";
import type { ComputerUseAuthPrompt, ComputerUseStatus } from "@shared/types/computer-use/computerUse.types";
import type { BrowserControlService } from "@main/types/browser/browserCdp.types";
import type { ComputerUseDriver, ComputerUseService } from "@main/types/computer-use/driver.types";
import type { ObsidianVaultService } from "@main/types/obsidian/obsidian.types";
import type { SecretService } from "@main/types/secrets/secrets.types";
import type { SecretPrompt, VaultSecret } from "@shared/types/secrets/secrets.types";
import type { AppService } from "@main/types/apps/apps.types";
import type { TaskImportSourceService } from "@main/types/tasks/importSources.types";
import type { AppBuildStep, AppRenderData, AppSummary } from "@shared/types/apps/apps.types";
import type { TaskImportSource } from "@shared/types/tasks/importSources.types";
import type { SlashCommandEntry, SlashCommandsRequest } from "@shared/types/conversation/slashCommands.types";

/** Everything the runtime needs from its host. Nothing it imports may reach Electron; see `npm run check:runtime-imports`. */
export interface NativeRuntimeOptions extends NoraSettingsOptions {
  workerWorkspaces?: NoraWorkerWorkspaces;
  /** Nora root folder (`~/.nora`); holds `~/.nora/USER.md` and `~/.nora/bots/<id>/`. Defaults to the parent of `stateDirectory`. */
  noraRoot?: string;
  stateDirectory: string;
  /** The user's other computers, for Nora's tools; absent on hosts without an account. */
  devices?: NoraDevicePort;
  personalDirectory: string;
  /** How this host protects saved secrets and sign-ins. */
  secretCodecs: SecretCodecs;
  /** Controls desktop apps; absent on hosts without a desktop. */
  computerUseDriver?: ComputerUseDriver;
  /** Reads files attached to user messages for provider input. */
  attachments: TurnAttachmentReader;
  projects(): readonly ProjectSummary[];
  /** Paths of a project's ready worktrees, offered to threads as extra checkouts. */
  projectCheckouts(projectId: string): readonly string[];
  activateWorkspace(path: string): Promise<void>;
  chooseFolder(): Promise<{ path: string; name: string } | null>;
  openFolder(path: string): Promise<void>;
  /** Task boards for Nora's tools, backed by the workspace service. */
  tasks?: NoraTaskStore;
  onTasksChanged?: (projectId: string) => void;
  /** Workflows for Nora's tools, backed by the app's workflow runner. */
  workflows?: NoraWorkflowStore;
  /** Open terminals for Nora's tools, backed by the session orchestrator. */
  terminals?: NoraTerminalStore;
  /** Electron CDP browser control service for Nora's browser_* MCP tools. */
  browser?: BrowserControlService;
  /** Why no bot may work and no routine may run now, for the user; null while they may. */
  botsPaused?: () => string | null;
  /** Called with a bot's id whenever its routines or routine runs change. */
  onRoutinesChanged(botId: string): void;
  /** Called with a bot's id whenever files, skills or daily logs in its bot home change. */
  onBotHomeChanged?: (botId: string) => void;
  /** Opens a connector's OAuth sign-in page in the user's browser. */
  openExternal(url: string): Promise<void>;
  /** Optional organisation connector governance policy gate. */
  connectorPolicy?: import("@main/types/org-server/policy.types").ConnectorPolicyGate;
  /** Called with every connector whenever one's configuration or status changes. */
  onConnectorsChanged(connectors: Connector[]): void;
  /** Called with every connector authorize prompt waiting on the user whenever one opens or closes. */
  onConnectorAuthPromptsChanged(prompts: ConnectorAuthPrompt[]): void;
  /** Called with every secret prompt waiting on the user whenever one opens or closes. */
  onSecretPromptsChanged(prompts: SecretPrompt[]): void;
  /** Called with every saved secret (never values) whenever one is saved or deleted. */
  onSecretVaultChanged(secrets: VaultSecret[]): void;
  /** Called with every app whenever one is created, edited, renamed, trusted or deleted. */
  onAppsChanged(apps: AppSummary[]): void;
  /** Called with an app's render data whenever one of its sources loads or fails. */
  onAppData(data: AppRenderData): void;
  /** Called as a builder thread's tools make progress. */
  onAppBuildStep(step: AppBuildStep): void;
  /** Called whenever an app alert starts or stops firing. */
  onAppAlertsChanged(): void;
  /** Called whenever repeatable connector task import sources change. */
  onTaskImportSourcesChanged?: (sources: TaskImportSource[]) => void;
  /** Called whenever pending OS Computer Use per-window authorization prompts change. */
  onComputerUsePromptsChanged?: (prompts: ComputerUseAuthPrompt[]) => void;
  /** Called whenever OS Computer Use status or authorized windows change. */
  onComputerUseStatusChanged?: (status: ComputerUseStatus) => void;
}
export interface NativeRuntime {
  host: ExecutionHost;
  personalization: PersonalizationService;
  catalog: WorkspaceCatalog;
  botHome: BotHomeStore;
  memory: BotMemoryStore;
  memoryReviewLog: MemoryReviewLog;
  routines: RoutineScheduler;
  /** Connectors added in Nora and the gateway threads reach them through. */
  connectors: ConnectorService;
  /** Authorize prompts while a connector tool call waits on OAuth sign-in. */
  connectorAuthPrompts: ConnectorAuthPromptBroker;
  /** Secrets the user saved for threads to use, and the prompts waiting on them. */
  secrets: SecretService;
  /** Apps built by agents over the user's connectors. */
  apps: AppService;
  /** Direct-MCP repeatable connector task import sources. */
  taskImportSources: TaskImportSourceService;
  /** Opt-in OS desktop computer-use service with per-window authorization. */
  computerUse: ComputerUseService;
  /** Native local Obsidian vault service for MCP tools and workspace bindings. */
  obsidian: ObsidianVaultService;
  /** Starts a side chat off a bot or group chat; see `startChatBranch`. */
  startBranch(request: ChatBranchRequest): Promise<string>;
  /** Names a branch from a message with the simple AI tasks model. */
  nameBranch(message: string): Promise<string>;
  /** What a direct chat's next message would send to its router and work thread; see `previewDirectContext`. */
  previewDirectContext(request: DirectContextRequest): DirectContextPreview;
  /** Lists composer slash commands and agents for the requested provider and workspace. */
  listSlashCommands(request: SlashCommandsRequest): Promise<SlashCommandEntry[]>;
  /** Stops the host, Nora's tool server and the connector gateway. */
  shutdown(): Promise<void>;
}
