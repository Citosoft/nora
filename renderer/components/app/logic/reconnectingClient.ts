import { ConversationAccessError } from "@shared/conversations/errors";
import type { ConversationClient, ReconnectingClientDeps } from "@/components/app/types/conversationClient.types";

/**
 * A client whose subscriptions outlive an error or a dropped connection. A failed one resumes after the last event it delivered, so
 * views neither miss nor repeat updates. A cursor the computer itself no longer recognises cannot be resumed and is
 * reported; before it has connected, its cursor is simply not known yet.
 */
export function createReconnectingClient(client: ConversationClient, { online, schedule }: ReconnectingClientDeps): ConversationClient {
  return {
    ...client,
    subscribe(listener) {
      let after = listener.after;
      let closed = false;
      let stop = (): void => {};
      const { onEvents } = listener;
      const open = (): void => {
        if (closed) return;
        stop = client.subscribe({ ...listener, after,
          onEvent(event) { after = event.cursor; listener.onEvent(event); },
          ...(onEvents ? { onEvents(events) { after = events.at(-1)?.cursor ?? after; onEvents(events); } } : {}),
          onError(error) {
            if (closed) return;
            if (online() && error instanceof ConversationAccessError && error.code === "cursor") { closed = true; listener.onError(error); return; }
            stop = schedule(open);
          } });
      };
      open();
      return () => { closed = true; stop(); };
    }
  };
}
