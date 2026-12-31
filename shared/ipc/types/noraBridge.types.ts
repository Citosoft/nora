import type { AppBridge } from "./appGateway.types";
import type { IntegrationBridge } from "./integrationGateway.types";
import type { LoopBridge } from "./loopGateway.types";
import type { SessionBridge } from "./sessionGateway.types";
import type { SystemBridge } from "./systemGateway.types";
import type { ToolingBridge } from "./toolingGateway.types";
import type { WorkspaceBridge } from "./workspaceGateway.types";
import type { ConversationBridge } from "./conversationGateway.types";
import type { PersonalizationBridge } from "./personalizationGateway.types";
import type { BotHomeBridge } from "./botHomeGateway.types";
import type { BotMemoryBridge } from "./botMemoryGateway.types";
import type { HomeFocusBridge } from "@shared/types/focus/home.types";
import type { CalendarBridge } from "./calendarGateway.types";
import type { BotRoutineBridge } from "./botRoutineGateway.types";
import type { ConnectorBridge } from "./connectorGateway.types";
import type { SecretBridge } from "./secretGateway.types";
import type { ChatBranchBridge } from "./chatBranchGateway.types";
import type { DirectContextBridge } from "./directContextGateway.types";
import type { InboxBridge } from "./inboxGateway.types";
import type { AppsBridge } from "./appsGateway.types";
import type { AccountBridge } from "@shared/types/account/account.types";
import type { SettingsSyncBridge } from "@shared/types/settings-sync/sync.types";
import type { RemoteRuntimesBridge } from "./remoteRuntimesGateway.types";
import type { SoftwareBridge } from "./softwareGateway.types";
import type { RemoteAccessBridge } from "./remoteAccessGateway.types";
import type { OrganizationBridge } from "./organizationGateway.types";
import type { KeybindingsBridge } from "./keybindingsGateway.types";
import type { IslandAppBridge } from "@shared/types/island/island.types";
import type { AppImportBridge } from "./appImportGateway.types";
import type { TaskImportBridge } from "./taskImportGateway.types";
import type { HtmlPreviewBridge } from "@shared/types/conversation/htmlPreview.types";
import type { SlashCommandsBridge } from "@shared/types/conversation/slashCommands.types";
import type { ComputerUseBridge } from "./computerUseGateway.types";
import type { ObsidianBridge } from "./obsidianGateway.types";

export interface NoraBridge
  extends AppBridge,
    IntegrationBridge,
    LoopBridge,
    SessionBridge,
    SystemBridge,
    ToolingBridge,
    WorkspaceBridge {
  settingsSync: SettingsSyncBridge;
  account: AccountBridge;
  conversations: ConversationBridge;
  personalization: PersonalizationBridge;
  botHome: BotHomeBridge;
  botMemory: BotMemoryBridge;
  botRoutines: BotRoutineBridge;
  homeFocus: HomeFocusBridge;
  calendar: CalendarBridge;
  connectors: ConnectorBridge;
  secrets: SecretBridge;
  chatBranches: ChatBranchBridge;
  directContext: DirectContextBridge;
  inbox: InboxBridge;
  apps: AppsBridge;
  remoteAccess: RemoteAccessBridge;
  remoteRuntimes: RemoteRuntimesBridge;
  software: SoftwareBridge;
  organizations: OrganizationBridge;
  keybindings: KeybindingsBridge;
  island: IslandAppBridge;
  appImport: AppImportBridge;
  taskImports: TaskImportBridge;
  slashCommands: SlashCommandsBridge;
  htmlPreviews: HtmlPreviewBridge;
  computerUse: ComputerUseBridge;
  obsidian: ObsidianBridge;
}
