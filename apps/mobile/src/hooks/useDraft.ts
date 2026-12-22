import { useCallback, useSyncExternalStore } from "react";
import { useRemoteAccess } from "./useRemoteAccess";

/** One chat's unsent text, saved on the device under a key from `draftKeys`. */
export function useDraft(key: string): readonly [string, (text: string) => void] {
  const { drafts } = useRemoteAccess();
  const read = useCallback(() => drafts.get(key), [drafts, key]);
  const draft = useSyncExternalStore(drafts.subscribe, read, read);
  const setDraft = useCallback((text: string) => drafts.set(key, text), [drafts, key]);
  return [draft, setDraft];
}
