import type { ConversationEndpoint } from "@main/types/execution/endpoint.types";
import type { ConversationHost } from "@main/types/execution/gateway.types";
import { readConversation } from "./readConversation";

/** Threads that run on this computer. */
export function createLocalEndpoint(host: ConversationHost): ConversationEndpoint {
  return {
    environmentId: host.environmentId,
    execute: (command) => host.execute(command),
    read: (request) => readConversation(host, request),
    cursor: () => host.eventCursor(),
    watch: ({ conversationId, onChange, onClosed }) => host.subscribe({ after: host.eventCursor(), conversationId, onError: onClosed,
      onEvent: (event) => onChange({ cursor: event.cursor, item: event.payload.kind === "item" }) }),
    local: host
  };
}
