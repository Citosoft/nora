import { threadHostSchema } from "@shared/remote-access/threadHost";
import { readProviderOptions } from "./providerOptions";
import { readProviderUsage } from "./providerUsage";
import { readBotNotifications, readBotRoutines } from "./botProfile";
import { readRemoteManagement } from "./management";
import { RUNTIME_CAPABILITIES, runtimeInfoSchema, projectsResponseSchema, botsQuerySchema, botsResponseSchema, conversationsResponseSchema, conversationsQuerySchema,
  conversationDetailResponseSchema, timelineResponseSchema, timelineQuerySchema, tasksResponseSchema, eventsQuerySchema, eventsResponseSchema, inboxResponseSchema } from "@shared/remote-access/runtimeApi";
import { REMOTE_API_VERSION } from "@shared/remote-access/constants";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import type { RuntimeCapability } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeRoute } from "@main/types/remote-access/http/routes.types";
import { RuntimeFailure } from "./failure";
import { readRemoteOrgThread } from "./inbox";
import { REMOTE_INBOX_ITEM_KINDS } from "@shared/inbox/contracts";
import { remoteEventPage, remoteHeader } from "./remoteRuns";
import { listRemoteBots } from "./botChats";
import { withLastMessages } from "./botPreviews";
import { messageLabel } from "@shared/conversations/messageAttachments";

export function requireRemoteConversation(options: RuntimeApiOptions, id: string) {
  const header = options.host.header(id);
  if (!header || header.conversation.workspace.environmentId !== options.host.environmentId) throw new RuntimeFailure("not-found", "This conversation does not exist on this runtime.");
  return header;
}

/** File sending needs upload storage; settings and bot management need the management service. */
function offersCapability(options: RuntimeApiOptions, capability: RuntimeCapability): boolean {
  if (capability === "attachments.upload" || capability === "messages.attachments") return Boolean(options.attachments);
  if (capability === "software.update") return Boolean(options.software);
  if (capability === "agents.sign-in") return Boolean(options.agentAccounts);
  if (capability === "connectors.manage") return Boolean(options.connectors);
  if (capability === "workspaces.add") return Boolean(options.workspaces);
  if (capability === "workspace.files") return Boolean(options.files);
  if (capability === "workspace.terminals") return Boolean(options.terminals);
  if (capability === "providers.usage") return Boolean(options.providerUsage);
  if (capability === "bots.routines" || capability === "routines.manage") return Boolean(options.routines);
  if (capability === "bots.allowance") return Boolean(options.botAllowance);
  if (capability === "bots.notifications") return Boolean(options.botNotifications);
  if (capability === "org.approvals") return Boolean(options.respondOrgApproval);
  if (capability === "org.threads") return Boolean(options.readOrgThread && options.replyOrgThread);
  return Boolean(options.management) || (capability !== "settings.manage" && capability !== "bots.manage" && capability !== "bots.definitions");
}

/** Validates outbound shapes as well as incoming queries so provider additions cannot leak raw payloads. */
export async function readRuntimeRoute(options: RuntimeApiOptions, route: RuntimeRoute, query: URLSearchParams): Promise<Response> {
  const host = options.host;
  switch (route.kind) {
    case "info": return Response.json(runtimeInfoSchema.parse({ apiVersion: REMOTE_API_VERSION, runtimeVersion: options.runtimeVersion,
      name: options.name(), environment: options.environment, environmentId: host.environmentId, capabilities: RUNTIME_CAPABILITIES.filter((capability) => offersCapability(options, capability)), cursor: host.eventCursor() }));
    case "settings": case "bot-settings": return readRemoteManagement(options, route.kind);
    case "bot-routines": return readBotRoutines(options, route.id);
    case "bot-notifications": return readBotNotifications(options, route.id);
    case "provider-options": return readProviderOptions(options, query);
    case "provider-usage": return readProviderUsage(options);
    case "projects": return Response.json(projectsResponseSchema.parse({ projects: options.boot().workspaces.map(({ id, name, kind }) => ({ id, name, kind })) }));
    case "thread-host": return Response.json(threadHostSchema.parse(options.boot()));
    case "bots": {
      const { include } = botsQuerySchema.parse(Object.fromEntries(query));
      const bots = listRemoteBots(options.boot(), host.summaries());
      return Response.json(botsResponseSchema.parse({ bots: include ? withLastMessages(host, bots) : bots }));
    }
    case "conversations": {
      const input = conversationsQuerySchema.parse(Object.fromEntries(query));
      const conversations = host.summaries(input.projectId).filter(({ conversation }) => conversation.workspace.environmentId === host.environmentId
        && (input.settled === undefined || !!conversation.archivedAt === (input.settled === "true")));
      return Response.json(conversationsResponseSchema.parse({ conversations }));
    }
    case "conversation": {
      const header = requireRemoteConversation(options, route.id);
      const timeline = host.conversationHistory({ conversationId: route.id, scope: "timeline", limit: 100 });
      return Response.json(conversationDetailResponseSchema.parse({ header: remoteHeader(header), timeline }));
    }
    case "timeline": {
      requireRemoteConversation(options, route.id);
      const input = timelineQuerySchema.parse(Object.fromEntries(query));
      return Response.json(timelineResponseSchema.parse({ page: host.conversationHistory({ ...input, conversationId: route.id, scope: "timeline" }) }));
    }
    case "events": {
      const input = eventsQuerySchema.parse(Object.fromEntries(query));
      if (input.conversationId) requireRemoteConversation(options, input.conversationId);
      return Response.json(eventsResponseSchema.parse(remoteEventPage(host.history(input.conversationId, input.after, input.limit))));
    }
    case "tasks": {
      const tasks = host.summaries().flatMap(({ conversation }) => {
        if (conversation.workspace.environmentId !== host.environmentId) return [];
        const header = requireRemoteConversation(options, conversation.id);
        return [...header.activeRuns, ...header.queuedRuns].map((run) => ({ conversationId: conversation.id, conversationTitle: conversation.title,
          projectId: conversation.workspace.projectId, run: { id: run.id, state: run.state, createdAt: run.createdAt, updatedAt: run.updatedAt, failure: run.failure },
          label: messageLabel(run.chatText ?? run.instruction, run).slice(0, 240), pendingRequestCount: header.pendingRequests.filter((request) => request.runId === run.id).length }));
      });
      return Response.json(tasksResponseSchema.parse({ tasks }));
    }
    case "inbox": return Response.json(inboxResponseSchema.parse({ items: options.inbox.snapshot().items.filter((item) => REMOTE_INBOX_ITEM_KINDS.has(item.kind)) }));
    case "inbox-org-thread": return readRemoteOrgThread(options, query);
    default: throw new RuntimeFailure("not-found", "This runtime endpoint does not exist.");
  }
}
