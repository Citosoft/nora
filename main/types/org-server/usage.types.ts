import type { Conversation, ConversationEvent, ConversationRun } from "@shared/types/conversation/contracts.types";
import type { OrganizationView } from "@shared/types/org-server/gateway.types";
import type { UsageRecord, UsageTool, UsageToolCategory } from "@shared/types/org-server/usage.types";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { EventSubscription } from "@main/types/execution/engine.types";
import type { OrganizationService } from "./service.types";

/** A tool call as a usage record names it: never its arguments or output. */
export interface UsageToolIdentity {
  readonly name: string;
  readonly category: UsageToolCategory;
}

export interface UsageRecordInput {
  readonly conversation: Conversation;
  readonly run: ConversationRun;
  readonly tools: readonly UsageTool[];
}

/** A record waiting to upload, addressed to the org that was active when its turn finished. */
export interface QueuedUsageRecord {
  readonly server: string;
  readonly orgId: string;
  readonly record: UsageRecord;
}

export interface UsageOutboxState {
  readonly version: 1;
  readonly records: readonly QueuedUsageRecord[];
}

export interface OrgUsageCollectorOptions {
  readonly organizations: () => Pick<OrganizationService, "view" | "run"> | null;
  readonly conversation: (id: string) => Conversation | null;
  readonly store: JsonFileStore<UsageOutboxState>;
  readonly now: () => number;
  readonly onError: (error: unknown) => void;
  /** Delay before uploading a small batch; a full batch uploads at once. */
  readonly flushDelayMs?: number;
}

export interface OrgUsageCollector {
  /** Loads records queued before the last quit; call once before events arrive. */
  start(): Promise<void>;
  onEvent(event: ConversationEvent): void;
  onOrganizationsChanged(view: OrganizationView): void;
  /** Uploads everything queued now; resolves once the attempt settles. */
  flush(): Promise<void>;
  dispose(): Promise<void>;
}

/** The slice of the execution host the usage collector reads: its live event stream and conversation headers. */
export interface UsageEventSource {
  subscribe(input: EventSubscription): () => void;
  eventCursor(): number;
  header(conversationId: string): { readonly conversation: Conversation } | null;
}

export interface OrgUsageRuntimeOptions {
  readonly host: UsageEventSource;
  readonly organizations: () => Pick<OrganizationService, "view" | "run"> | null;
  readonly stateDirectory: string;
}

export interface OrgUsageRuntime {
  onOrganizationsChanged(view: OrganizationView): void;
  dispose(): Promise<void>;
}
