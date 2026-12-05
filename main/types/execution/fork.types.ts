import type { Conversation, ConversationCommand, ConversationRun, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { ExecutionStore } from "./store.types";
import type { ProviderResolver } from "./provider.types";
import type { WorkspaceAuthority } from "./workspace.types";

export type ForkCommand = Extract<ConversationCommand, { kind: "fork" }>;

/** Host-prepared fork payload committed atomically when admitting a `fork` command. */
export interface PreparedFork {
  conversation: Conversation;
  runs: ConversationRun[];
  items: TimelineItem[];
}

export interface ForkConversationDeps {
  store: Pick<ExecutionStore, "environmentId" | "snapshot">;
  providers: ProviderResolver;
  workspaces: Pick<WorkspaceAuthority, "prepare">;
  now: () => string;
}
