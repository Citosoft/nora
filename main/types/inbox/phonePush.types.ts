import type { InboxService } from "@main/types/inbox/inbox.types";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import type { PushNotification } from "@shared/types/remote-access/push.types";

/** Bots whose phone notifications the user turned off; every other bot notifies. */
export interface PhoneMutedBots {
  has(botId: string): boolean;
  set(botId: string, muted: boolean): void;
}

export type PhonePushOutcome = { kind: "sent"; delivered: number } | { kind: "skipped" };

export interface PhonePushNotifierDeps {
  inbox: Pick<InboxService, "snapshot" | "subscribe">;
  now(): string;
  /** The user's "Notify my phone" setting; read when items arrive. */
  enabled(): boolean;
  /** Whether the user turned phone notifications off for the bot this item came from. */
  muted?(item: InboxItem): boolean;
  /** Sends one batch of at most `PUSH_LIMITS.maxNotificationsPerRequest`; may reject. */
  send(notifications: readonly PushNotification[]): Promise<PhonePushOutcome>;
  setTimeout(callback: () => void, delayMs: number): { cancel(): void };
  /** How long to gather items that arrive together before sending. */
  batchDelayMs?: number;
  /** Reports a failed send; must not throw. */
  onError?(error: unknown): void;
}
