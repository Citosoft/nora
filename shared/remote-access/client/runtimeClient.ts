import { workbenchResponseSchema } from "@shared/remote-access/workbench";
import { softwareSchema } from "@shared/software-updates/contracts";
import { agentAccountsResponseSchema } from "@shared/remote-access/agentAccounts";
import { botAllowanceResponseSchema } from "@shared/remote-access/botAllowance";
import { botDefinitionsResponseSchema } from "@shared/remote-access/botDefinitions";
import { remoteConnectorsResponseSchema } from "@shared/remote-access/connectors";
import { computerRoutinesResponseSchema } from "@shared/remote-access/botRoutines";
import { workspacesResponseSchema } from "@shared/remote-access/workspaces";
import { threadHostSchema } from "@shared/remote-access/threadHost";
import { remoteAttachmentResponseSchema } from "@shared/remote-access/attachments";
import { botNotificationsResponseSchema, botRoutinesResponseSchema } from "@shared/remote-access/botProfile";
import { remoteSettingsSchema, botSettingsResponseSchema } from "@shared/remote-access/management";
import type { z } from "zod";
import { providerOptionsResponseSchema, providerUsageResponseSchema, RUNTIME_ROUTES, botsResponseSchema, commandResponseSchema, conversationDetailResponseSchema, conversationsResponseSchema, eventsResponseSchema,
  projectsResponseSchema, readOrgThreadRemoteResponseSchema, realtimeTicketResponseSchema, replyOrgThreadRemoteResponseSchema, respondOrgApprovalRemoteResponseSchema, runtimeApiErrorSchema, runtimeInfoSchema, tasksResponseSchema,
  threadReadResponseSchema, timelineResponseSchema, inboxResponseSchema } from "@shared/remote-access/runtimeApi";
import type { CommandReceipt } from "@shared/types/conversation/contracts.types";
import type { RuntimeApiErrorCode } from "@shared/types/remote-access/runtimeApi.types";
import { REMOTE_CLIENT_HEADER } from "@shared/remote-access/constants";
import type { HttpMethod } from "@shared/types/remote-access/client/http.types";
import type { RuntimeClient, RuntimeClientConfig } from "@shared/types/remote-access/client/runtimeClient.types";
import { requestJson } from "@shared/remote-access/client/requestJson";
import { REQUEST_TIMEOUTS } from "@shared/remote-access/client/timeouts";
import { runtimeOrigin, runtimeRealtimeOrigin, withQuery } from "@shared/remote-access/client/runtimeOrigin";

export function createRuntimeClient(config: RuntimeClientConfig): RuntimeClient {
  const origin = runtimeOrigin(config.hostname);
  const headers = config.clientLabel ? { [REMOTE_CLIENT_HEADER]: config.clientLabel } : undefined;
  const call = <T>(method: HttpMethod, path: string, schema: z.ZodType<T>, body?: object, timeoutMs?: number): Promise<T> =>
    requestJson<T, RuntimeApiErrorCode>({
      service: "runtime", method, url: `${origin}${path}`, getToken: config.getToken, fetch: config.fetch,
      timeoutMs: timeoutMs ?? (method === "GET" ? config.timeoutMs : config.commandTimeoutMs), schema, errorSchema: runtimeApiErrorSchema,
      ...(headers ? { headers } : {}), ...(body === undefined ? {} : { body })
    });
  const command = async (path: string, body: object): Promise<CommandReceipt> =>
    (await call("POST", path, commandResponseSchema, body)).receipt;

  return {
    origin,
    uploadAttachment: async (request) => (await call("POST", RUNTIME_ROUTES.attachments, remoteAttachmentResponseSchema, request, 120_000)).attachment,
    info: () => call("GET", RUNTIME_ROUTES.info, runtimeInfoSchema),
    providerOptions: (projectId) => call("GET", withQuery(RUNTIME_ROUTES.providerOptions, { projectId }), providerOptionsResponseSchema),
    providerUsage: () => call("GET", RUNTIME_ROUTES.providerUsage, providerUsageResponseSchema),
    projects: async () => (await call("GET", RUNTIME_ROUTES.projects, projectsResponseSchema)).projects,
    bots: async () => (await call("GET", withQuery(RUNTIME_ROUTES.bots, { include: "lastMessage" }), botsResponseSchema)).bots,
    settings: () => call("GET", RUNTIME_ROUTES.settings, remoteSettingsSchema),
    updateSettings: (patch) => call("POST", RUNTIME_ROUTES.settings, remoteSettingsSchema, patch),
    botSettings: async () => (await call("GET", RUNTIME_ROUTES.botSettings, botSettingsResponseSchema)).bots,
    saveBot: async (input) => (await call("POST", RUNTIME_ROUTES.botSettings, botSettingsResponseSchema, input)).bots,
    botRoutines: async (botId) => (await call("GET", RUNTIME_ROUTES.botRoutines(botId), botRoutinesResponseSchema)).routines,
    updateBotRoutine: async (botId, request) => (await call("POST", RUNTIME_ROUTES.botRoutines(botId), botRoutinesResponseSchema, request)).routines,
    botNotifications: (botId) => call("GET", RUNTIME_ROUTES.botNotifications(botId), botNotificationsResponseSchema),
    setBotNotifications: (botId, enabled) => call("POST", RUNTIME_ROUTES.botNotifications(botId), botNotificationsResponseSchema, { enabled }),
    conversations: async (query = {}) => {
      const settled = query.settled === undefined ? undefined : String(query.settled);
      const path = withQuery(RUNTIME_ROUTES.conversations, { projectId: query.projectId, settled });
      return (await call("GET", path, conversationsResponseSchema)).conversations;
    },
    conversation: (conversationId) => call("GET", RUNTIME_ROUTES.conversation(conversationId), conversationDetailResponseSchema),
    timeline: async (conversationId, query) =>
      (await call("GET", withQuery(RUNTIME_ROUTES.timeline(conversationId), { before: query.before, limit: query.limit }), timelineResponseSchema)).page,
    tasks: async () => (await call("GET", RUNTIME_ROUTES.tasks, tasksResponseSchema)).tasks,
    events: (query) => call("GET", withQuery(RUNTIME_ROUTES.events, { after: query.after, conversationId: query.conversationId, limit: query.limit }),
      eventsResponseSchema),
    realtimeTicket: () => call("POST", RUNTIME_ROUTES.ticket, realtimeTicketResponseSchema, {}),
    realtimeUrl: (ticket) => `${runtimeRealtimeOrigin(config.hostname)}${withQuery(RUNTIME_ROUTES.realtime, { ticket })}`,
    createConversation: (request) => command(RUNTIME_ROUTES.conversations, request),
    createBotChat: (botId, request) => command(RUNTIME_ROUTES.botChat(botId), request),
    sendMessage: (conversationId, request) => command(RUNTIME_ROUTES.messages(conversationId), request),
    decideAction: (requestId, request) => command(RUNTIME_ROUTES.decision(requestId), request),
    cancelTask: (runId, request) => command(RUNTIME_ROUTES.cancel(runId), request),
    updateConversation: (conversationId, request) => command(RUNTIME_ROUTES.updateConversation(conversationId), request),
    inbox: () => call("GET", RUNTIME_ROUTES.inbox, inboxResponseSchema),
    updateInbox: (change) => call("POST", RUNTIME_ROUTES.inbox, inboxResponseSchema, { command: change }),
    respondOrgApproval: async (request) => (await call("POST", RUNTIME_ROUTES.inboxOrgApproval, respondOrgApprovalRemoteResponseSchema, request)).approval,
    readOrgThread: (query) => call("GET", withQuery(RUNTIME_ROUTES.inboxOrgThread, query), readOrgThreadRemoteResponseSchema),
    replyOrgThread: (request) => call("POST", RUNTIME_ROUTES.inboxOrgThreadReply, replyOrgThreadRemoteResponseSchema, request),
    software: (request) => call("POST", RUNTIME_ROUTES.software, softwareSchema, request),
    agentAccounts: (request) => call("POST", RUNTIME_ROUTES.agentAccounts, agentAccountsResponseSchema, request),
    connectors: (request) => call("POST", RUNTIME_ROUTES.connectors, remoteConnectorsResponseSchema, request),
    computerRoutines: (request) => call("POST", RUNTIME_ROUTES.computerRoutines, computerRoutinesResponseSchema, request),
    botAllowance: (request) => call("POST", RUNTIME_ROUTES.botAllowance, botAllowanceResponseSchema, request),
    botDefinitions: (request) => call("POST", RUNTIME_ROUTES.botDefinitions, botDefinitionsResponseSchema, request),
    workspaces: (request) => call("POST", RUNTIME_ROUTES.workspaces, workspacesResponseSchema, request),
    workbench: (request) => call("POST", RUNTIME_ROUTES.workbench, workbenchResponseSchema, request, REQUEST_TIMEOUTS.workbenchMs),
    terminalUrl: (ticket) => `${runtimeRealtimeOrigin(config.hostname)}${withQuery(RUNTIME_ROUTES.terminalStream, { ticket })}`,
    threadHost: () => call("GET", RUNTIME_ROUTES.threadHost, threadHostSchema),
    executeThread: (request) => command(RUNTIME_ROUTES.threadExecute, request),
    readThread: async (request) => (await call("POST", RUNTIME_ROUTES.threadRead, threadReadResponseSchema, request, REQUEST_TIMEOUTS.threadReadMs)).result
  };
}
