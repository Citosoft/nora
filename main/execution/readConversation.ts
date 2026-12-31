import { readResultSchema } from "@shared/conversations/gateway";
import type { ReadConversationRequest, ReadConversationResult } from "@shared/ipc/types/conversationGateway.types";
import type { ConversationReadHost } from "@main/types/execution/gateway.types";

/** Answers one conversation read on its owning host, for this computer's window and for remote clients alike. */
export async function readConversation(host: ConversationReadHost, request: ReadConversationRequest): Promise<ReadConversationResult> {
  let result: ReadConversationResult;
  switch (request.kind) {
    case "external-sessions": result = { kind: "external-sessions", result: await host.externalSessions(request.providerKind, request.instanceId, request.workspace) }; break;
    case "header": result = { kind: "header", header: host.header(request.conversationId) }; break;
    case "thread-reference": result = { kind: "thread-reference", reference: await host.reference(request.conversationId) }; break;
    case "context": result = { kind: "context", context: await host.context(request.conversationId) }; break;
    case "summaries": result = { kind: "summaries", summaries: host.summaries(request.projectId) }; break;
    case "history": result = { kind: "history", page: host.conversationHistory(request) }; break;
    case "events": result = { kind: "events", page: host.history(request.conversationId, request.after, request.limit, request.excludeItems) }; break;
    case "catalog": result = { kind: "catalog", result: await host.catalog(request.providerKind, request.instanceId, request.workspace) }; break;
    case "outputs": result = { kind: "outputs", threads: host.outputs(request.projectId) }; break;
    case "output-file": result = { kind: "output-file", file: await host.outputFile(request.conversationId, request.itemId, request.path, request.size) }; break;
  }
  return readResultSchema.parse(result);
}
