import { createDraftBuffer } from "@/components/app/logic/draftBuffer";
import type { ComposerDraftBuffer, ComposerDraftBufferDeps } from "@/components/app/types/composerInput.types";

/** The composer's draft: shown immediately, saved once typing pauses. */
export function createComposerDraftBuffer({ value, publish, display }: ComposerDraftBufferDeps): ComposerDraftBuffer {
  let draft = value;
  const show = (text: string): void => { draft = text; display(text); };
  const buffer = createDraftBuffer({ value, read: () => draft, publish, replace: show });
  return {
    edit(text) {
      show(text);
      buffer.changed();
    },
    receive: buffer.receive,
    flush: buffer.flush,
    dispose: buffer.flush
  };
}
