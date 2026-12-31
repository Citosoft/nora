import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { EventBuffer } from "@main/types/remote-runtimes/endpoint.types";

const MAX_EVENTS = 400;
const DEFAULT_PAGE = 100;

export function createEventBuffer(maxEvents = MAX_EVENTS): EventBuffer {
  let events: ConversationEvent[] = [];
  /** Every event after this cursor is held; null until the stream starts. */
  let start: number | null = null;
  let latest = 0;
  return {
    cursor: () => latest,
    restart(cursor) { events = []; start = cursor; latest = cursor; },
    push(incoming) {
      for (const event of incoming) {
        // The host numbers events without gaps, so a gap is one this version of Nora could not read. Dropping the
        // earlier events sends views back to the host, which reports the problem instead of the update going missing.
        if (start === null || event.cursor !== latest + 1) { events = []; start = event.cursor - 1; }
        events.push(event);
        latest = event.cursor;
      }
      const excess = events.length - maxEvents;
      if (excess > 0) { start = events[excess - 1].cursor; events = events.slice(excess); }
    },
    page({ conversationId, after, limit = DEFAULT_PAGE, excludeItems }) {
      if (start === null || after < start || after > latest) return null;
      const found = events.filter((event) => event.cursor > after && (!conversationId || event.conversationId === conversationId)
        && !(excludeItems && event.payload.kind === "item")).slice(0, limit);
      // Streamed runs are trimmed for phones, so a window has to read those in full.
      if (found.some((event) => event.payload.kind === "run")) return null;
      return { schemaVersion: 1, after, nextCursor: found.at(-1)?.cursor ?? after, events: found };
    }
  };
}
