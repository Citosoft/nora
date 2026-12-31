import type { NoraBridge } from "@shared/ipc/types/noraBridge.types";
import { contextBridge } from "electron";
import { createConversationBridge } from "./preload/createConversationBridge";
import { createPersonalizationBridge } from "./preload/createPersonalizationBridge";
import { createBotHomeBridge } from "./preload/createBotHomeBridge";
import { createBotMemoryBridge } from "./preload/createBotMemoryBridge";
import { createBotRoutineBridge } from "./preload/createBotRoutineBridge";
import { homeFocusBridge } from "./preload/homeFocusBridge";
import { createCalendarBridge } from "./preload/createCalendarBridge";
import { createConnectorBridge } from "./preload/createConnectorBridge";
import { createSecretBridge } from "./preload/createSecretBridge";
import { createChatBranchBridge } from "./preload/createChatBranchBridge";
import { createDirectContextBridge } from "./preload/createDirectContextBridge";
import { createInboxBridge } from "./preload/createInboxBridge";
import { createAppsBridge } from "./preload/createAppsBridge";
import { createAccountBridge } from "./preload/createAccountBridge";
import { exposeAccountSession } from "./preload/exposeAccountSession";
import { createSettingsSyncBridge } from "./preload/createSettingsSyncBridge";
import { createSoftwareBridge } from "./preload/createSoftwareBridge";
import { createRemoteRuntimesBridge } from "./preload/createRemoteRuntimesBridge";
import { createRemoteAccessBridge } from "./preload/createRemoteAccessBridge";
import { createOrganizationBridge } from "./preload/createOrganizationBridge";
import { createKeybindingsBridge } from "./preload/createKeybindingsBridge";
import { createIslandBridge } from "./preload/createIslandBridge";
import { createAppImportBridge } from "./preload/createAppImportBridge";
import { createTaskImportBridge } from "./preload/createTaskImportBridge";
import { createHtmlPreviewBridge } from "./preload/createHtmlPreviewBridge";
import { createSlashCommandsBridge } from "./preload/createSlashCommandsBridge";
import { createComputerUseBridge } from "./preload/createComputerUseBridge";
import { createObsidianBridge } from "./preload/createObsidianBridge";

import { createAppBridge } from "./preload/createAppBridge";
import { createIntegrationBridge } from "./preload/createIntegrationBridge";
import { createLoopBridge } from "./preload/createLoopBridge";
import { createSessionBridge } from "./preload/createSessionBridge";
import { createSystemBridge } from "./preload/createSystemBridge";
import { createToolingBridge } from "./preload/createToolingBridge";
import { createWorkspaceBridge } from "./preload/createWorkspaceBridge";

const noraApi: NoraBridge = {
  settingsSync: createSettingsSyncBridge(),
  account: createAccountBridge(),
  conversations: createConversationBridge(),
  personalization: createPersonalizationBridge(),
  botHome: createBotHomeBridge(),
  botMemory: createBotMemoryBridge(),
  botRoutines: createBotRoutineBridge(),
  homeFocus: homeFocusBridge,
  calendar: createCalendarBridge(),
  connectors: createConnectorBridge(),
  secrets: createSecretBridge(),
  chatBranches: createChatBranchBridge(),
  directContext: createDirectContextBridge(),
  inbox: createInboxBridge(),
  apps: createAppsBridge(),
  remoteAccess: createRemoteAccessBridge(),
  remoteRuntimes: createRemoteRuntimesBridge(),
  software: createSoftwareBridge(),
  organizations: createOrganizationBridge(),
  keybindings: createKeybindingsBridge(),
  island: createIslandBridge(),
  appImport: createAppImportBridge(),
  taskImports: createTaskImportBridge(),
  slashCommands: createSlashCommandsBridge(),
  htmlPreviews: createHtmlPreviewBridge(),
  computerUse: createComputerUseBridge(),
  obsidian: createObsidianBridge(),
  ...createAppBridge(),
  ...createWorkspaceBridge(),
  ...createSessionBridge(),
  ...createToolingBridge(),
  ...createSystemBridge(),
  ...createIntegrationBridge(),
  ...createLoopBridge()
};

contextBridge.exposeInMainWorld("nora", noraApi);
exposeAccountSession();
