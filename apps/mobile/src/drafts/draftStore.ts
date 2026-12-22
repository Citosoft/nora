import { z } from "zod";
import type { DraftStore } from "@/types/drafts.types";
import type { KeyValueStorage } from "@/types/storage.types";

export const DRAFTS_STORAGE_KEY = "nora.drafts.v1";
const maxDrafts = 50;
const saveDelayMs = 300;
const draftsSchema = z.record(z.string(), z.string());

export const draftKeys = Object.freeze({
  newChat: (runtimeId: string) => `${runtimeId}/new`,
  chat: (runtimeId: string, conversationId: string) => `${runtimeId}/chat/${conversationId}`,
  bot: (runtimeId: string, botId: string, workspaceId: string | null) => `${runtimeId}/bot/${botId}/${workspaceId ?? "global"}`
});

export function createDraftStore(storage: KeyValueStorage, storageKey = DRAFTS_STORAGE_KEY): DraftStore {
  let drafts = new Map<string, string>();
  /** Keys changed since launch: a slow load must not bring back text the user has already edited or sent. */
  const touched = new Set<string>();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const notify = (): void => { for (const listener of listeners) listener(); };
  const save = async (): Promise<void> => {
    timer = null;
    if (drafts.size) await storage.setItem(storageKey, JSON.stringify(Object.fromEntries(drafts)));
    else await storage.removeItem(storageKey);
  };

  return {
    async load() {
      const raw = await storage.getItem(storageKey);
      if (!raw) return;
      try {
        const parsed = draftsSchema.safeParse(JSON.parse(raw));
        if (parsed.success) drafts = new Map([...Object.entries(parsed.data).filter(([key]) => !touched.has(key)), ...drafts]);
      } catch {
        // Corrupt storage is discarded; at worst the user retypes an unsent draft.
      }
      notify();
    },
    get: (key) => drafts.get(key) ?? "",
    set(key, text) {
      touched.add(key);
      // Re-inserting keeps the map ordered by last edit, so the oldest drafts are the ones dropped.
      drafts.delete(key);
      if (text) drafts.set(key, text);
      for (const oldest of [...drafts.keys()].slice(0, Math.max(0, drafts.size - maxDrafts))) drafts.delete(oldest);
      notify();
      timer ??= setTimeout(() => void save(), saveDelayMs);
    },
    async clear() {
      if (timer) clearTimeout(timer);
      for (const key of drafts.keys()) touched.add(key);
      drafts = new Map();
      notify();
      await save();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    }
  };
}
