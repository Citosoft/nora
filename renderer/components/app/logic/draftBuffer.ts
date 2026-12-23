import type { DraftBuffer, DraftBufferDeps } from "@/components/app/types/draftBuffer.types";

const PUBLISH_DELAY_MS = 200;

/** Keeps storage and shell subscribers out of the native input event's critical path. */
export function createDraftBuffer({ value, read, publish, replace }: DraftBufferDeps): DraftBuffer {
  let published = value;
  let unacknowledged: string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const flush = (): void => {
    if (timer === null) return;
    cancel();
    const text = read();
    if (text === published) return;
    published = text;
    unacknowledged.push(text);
    publish(text);
  };
  return {
    changed() {
      cancel();
      timer = setTimeout(flush, PUBLISH_DELAY_MS);
    },
    receive(text) {
      // Our own publishes come back as values, possibly late; none of them may overwrite newer local keystrokes.
      const acknowledged = unacknowledged.lastIndexOf(text);
      if (acknowledged >= 0) {
        unacknowledged = unacknowledged.slice(acknowledged + 1);
        return;
      }
      if (text === published) return;
      cancel();
      unacknowledged = [];
      published = text;
      replace(text);
    },
    flush,
    cancel
  };
}
