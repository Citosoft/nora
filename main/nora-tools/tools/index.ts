import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { NoraToolContext, NoraToolDeps } from "@main/types/nora-tools/noraTools.types";
import { threadToolScope } from "@main/execution/toolScope";
import { registerAppTools, registerModelListTool, registerWorkspaceListTool } from "./app";
import { registerAppBuilderTools } from "./apps";
import { registerBrowserTools } from "./browser";
import { registerComputerUseTools } from "./computerUse";
import { registerConnectorTools } from "./connectors";
import { registerDeviceTools } from "./devices";
import { registerObsidianTools } from "./obsidian";
import { registerBotTools, registerBotListTool } from "./bots";
import { registerBotHomeTools } from "./botHome";
import { registerAskBotTool, registerChatInteractions, registerChatTools, registerMemoryTools } from "./conversation";
import { registerSecretTools } from "./secrets";
import { registerRoutineListTool, registerRoutineTools } from "./routines";
import { registerTaskImportSourceTools, registerTaskTools } from "./tasks";
import { registerTerminalTools } from "./terminals";
import { registerThreadTools } from "./threads";
import { registerWorkflowTools, registerWorkflowReportTool } from "./workflows";
import { registerWorkerTools } from "./workers";

/**
 * Registers the tools for the calling thread's audience (see `audience` in the shared catalog). Every agent thread manages tasks,
 * keeps notes, uses saved secrets and reads past threads (bots see their own work). Nora and bots start and collect worker threads,
 * unless they are workers themselves. Nora also manages the app and workflows; bots read the chat they answer in. Plain workers get
 * a slim set so delegated turns do not pay for Nora admin catalogues.
 */
export function registerNoraTools(server: McpServer, context: NoraToolContext, deps: NoraToolDeps, requestSignal: AbortSignal): void {
  if (context.conversation.source?.kind === "workflow") {
    registerWorkflowReportTool(server, context, deps);
    // Reviewers only get the stage-report capability; app, memory-write and delegation tools cannot bypass read-only access.
    if (context.conversation.workspace.access === "read") return;
  }
  // An app's builder works through the app tools alone; secrets stay so a connector's key can be collected without passing through chat.
  if (threadToolScope(context.conversation) === "apps") { registerAppBuilderTools(server, context, deps); registerSecretTools(server, context, deps, requestSignal); return; }
  if (context.audience === "worker") {
    registerMemoryTools(server, context, deps);
    registerObsidianTools(server, context, deps);
    registerSecretTools(server, context, deps, requestSignal);
    registerThreadTools(server, context, deps);
    registerTaskTools(server, context, deps);
    if (context.conversation.workspace.access !== "read") {
      registerBrowserTools(server, context, deps, requestSignal);
    }
    return;
  }
  if (context.chat) registerChatInteractions(server, context, requestSignal);
  registerAskBotTool(server, context, deps, requestSignal);
  registerBotListTool(server, context, deps);
  registerDeviceTools(server, context, deps);
  registerModelListTool(server, context, deps);
  registerWorkspaceListTool(server, context, deps);
  registerTaskTools(server, context, deps);
  registerMemoryTools(server, context, deps);
  registerObsidianTools(server, context, deps);
  registerSecretTools(server, context, deps, requestSignal);
  registerThreadTools(server, context, deps);
  if (context.conversation.workspace.access !== "read") {
    registerBrowserTools(server, context, deps, requestSignal);
    registerComputerUseTools(server, context, deps, requestSignal);
  }
  // Both Nora and bots can track work; worker threads cannot recursively delegate.
  if (context.conversation.source?.kind !== "worker") registerWorkerTools(server, context, deps);
  if (context.audience === "bot") {
    registerBotHomeTools(server, context, deps);
    registerRoutineListTool(server, context, deps);
    if (context.conversation.bot?.capabilities?.canManageRoutines !== false) {
      registerRoutineTools(server, context, deps);
    }
    if (context.chat) registerChatTools(server, context, deps);
    return;
  }
  // Nora-only: routines, terminals, bot CRUD, apps and workflows stay off bot and worker surfaces to keep those cold starts cheap.
  registerRoutineListTool(server, context, deps);
  registerTerminalTools(server, context, deps);
  registerBotTools(server, context, deps);
  registerConnectorTools(server, context, deps, requestSignal);
  registerRoutineTools(server, context, deps);
  registerTaskImportSourceTools(server, context, deps);
  registerAppTools(server, context, deps);
  registerAppBuilderTools(server, context, deps);
  registerWorkflowTools(server, context, deps);
}
