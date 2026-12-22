/** Unsent composer text per chat, kept on the device so switching chats or closing the app never loses it. */
export interface DraftStore {
  load(): Promise<void>;
  get(key: string): string;
  set(key: string, text: string): void;
  clear(): Promise<void>;
  subscribe(listener: () => void): () => void;
}
