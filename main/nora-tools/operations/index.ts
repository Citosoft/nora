import { createSettingsOperations } from "./settings";
import type { NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import type { NoraConnectorOptions, NoraToolOperationOptions, NoraSettingsOptions } from "@main/types/nora-tools/operations.types";
import { createAppOperations } from "./app";
import { createAppsOperations } from "./apps";
import { createBrowserOperations } from "./browser";
import { createComputerUseOperations } from "./computerUse";
import { createObsidianOperations } from "./obsidian";
import { createAskOperations } from "./asks";
import { createMemoryOperations } from "./memory";
import { createConnectorOperations } from "./connectors";
import { createSecretOperations } from "./secrets";
import { createBotOperations } from "./bots";
import { createBotHomeOperations } from "./botHome";
import { createRoutineOperations } from "./routines";
import { createTaskOperations } from "./tasks";
import { createTaskImportSourceOperations } from "./taskImportSources";
import { createTerminalOperations } from "./terminals";
import { createThreadOperations } from "./threads";
import { createChatOperations } from "./chats";
import { createWorkflowOperations } from "./workflows";
import { createWorkerOperations } from "./workers";
import { createDeviceOperations } from "@main/nora-tools/devices/operations";

/**
 * Composes every tool domain. Nora, bot and plain-worker threads get different tool sets, and a bot answering in a group or
 * direct chat also reads that chat; the chats themselves get none (they run on Nora's coordinators).
 */
export function createNoraToolOperations(options: NoraToolOperationOptions & NoraSettingsOptions & NoraConnectorOptions): NoraToolDeps {
  const tasks = createTaskOperations(options);
  return {
    context(conversationId) {
      const conversation = options.host.header(conversationId)?.conversation;
      if (!conversation || conversation.group || conversation.direct) return null;
      if (!conversation.bot && conversation.source?.kind === "worker") return { conversation, audience: "worker" };
      const parent = conversation.parentId ? options.host.header(conversation.parentId)?.conversation : undefined;
      const chat = parent?.group || parent?.direct ? parent : undefined;
      const askUser = chat && options.chatQuestionFor?.(conversation);
      return { conversation, audience: conversation.bot ? "bot" : "nora", ...(chat ? { chat } : {}), ...(askUser ? { askUser } : {}) };
    },
    asks: createAskOperations(options),
    memory: createMemoryOperations(options),
    secrets: createSecretOperations(options),
    connectors: createConnectorOperations(options),
    bots: createBotOperations(options),
    botHome: createBotHomeOperations(options),
    app: createAppOperations(options),
    devices: createDeviceOperations(options),
    apps: createAppsOperations(options),
    browser: createBrowserOperations(options),
    computerUse: createComputerUseOperations(options),
    obsidian: createObsidianOperations(options),
    settings: createSettingsOperations(options),
    threads: createThreadOperations(options),
    chats: createChatOperations(options),
    tasks,
    taskImportSources: createTaskImportSourceOperations(options),
    terminals: createTerminalOperations(options),
    routines: createRoutineOperations(options),
    workflows: createWorkflowOperations(options, tasks),
    workers: createWorkerOperations(options)
  };
}
