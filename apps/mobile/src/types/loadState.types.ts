import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { RuntimeClient } from "./runtimeClient.types";

/** A remote value's lifecycle; `stale` keeps the last good value visible while a refresh failed. */
export type LoadState<T> =
  | { status: "loading" }
  | { status: "ready"; value: T; refreshing: boolean }
  | { status: "error"; message: string; stale: T | null };

/** A refreshable remote value as hooks hand it to screens. */
export interface SessionResource<T> {
  state: LoadState<T>;
  refresh: () => void;
}

/** One whose owner can also put a newer value in place. */
export interface ReplaceableResource<T> extends SessionResource<T> {
  /** Shows a value the computer just returned, dropping any slower load still on its way. */
  replace: (value: T) => void;
}

/** What a saved remote value needs to load, change and show a change before the computer confirms it. */
export interface EditableResourceOptions<T, Change> {
  /** Changing it reloads from scratch. */
  key: string;
  load(client: RuntimeClient): Promise<T>;
  /** Saves the change and returns the updated value. */
  save(client: RuntimeClient, change: Change): Promise<T>;
  /** The value as it will look once the change is saved. */
  preview(value: T, change: Change): T;
  isAffectedBy(events: readonly ConversationEvent[]): boolean;
}

export interface EditableResource<T, Change> {
  /** Null until it first loads. */
  value: T | null;
  loadError: string | null;
  saveError: string | null;
  saving: boolean;
  save: (change: Change) => void;
  refresh: () => void;
}
