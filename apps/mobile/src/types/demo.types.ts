import type { ConversationEvent, EventPayload, CommandReceipt } from "@shared/types/conversation/contracts.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";
import type { KeyValueStorage } from "./storage.types";
import type { StatusTone } from "./conversationState.types";
import type { MenuIcon } from "./icon.types";

/** The connection problems the demo can act out. */
export type DemoConnectionId = "online" | "brief-drop" | "computer-off" | "relay-paused" | "access-removed";

export interface DemoConnectionOption {
  id: DemoConnectionId;
  label: string;
  icon: MenuIcon;
  tone: StatusTone;
}

export interface DemoConnection {
  current(): DemoConnectionId;
  set(id: DemoConnectionId): void;
  /** Rejects as a real request would while the connection is down. */
  request(): Promise<void>;
  /** How the live socket closes; null while connected. */
  closeCode(): number | null;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

export interface DemoMode {
  active: boolean;
  storage: KeyValueStorage;
  connection: DemoConnection;
  enter(): void;
  exit(): void;
}
export interface DemoRuntime {
  client: RuntimeClient;
  subscribe(listener: (events: readonly ConversationEvent[]) => void): () => void;
  dispose(): void;
}
export interface DemoStore {
  threads: Map<string, ConversationView>;
  events: ConversationEvent[];
  now(): string;
  emit(conversationId: string, payload: EventPayload): void;
  receipt(commandId: string, conversationId: string): CommandReceipt;
  find(conversationId: string): ConversationView;
  schedule(action: () => void, delay: number): void;
}
