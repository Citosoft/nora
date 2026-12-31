import type { CommandReceipt, ConversationCommand } from "@shared/types/conversation/contracts.types";
import type { ReadConversationRequest, ReadConversationResult } from "@shared/ipc/types/conversationGateway.types";
import type { ExecutionHost } from "@main/execution/host";

/** Something a view may need to re-read. `item` marks streamed timeline content, which can be coalesced or skipped. */
export interface ConversationChange { cursor: number; item: boolean }
export interface ConversationWatcher {
  conversationId?: string;
  onChange(change: ConversationChange): void;
  /** The endpoint will report nothing further, for example because its computer was removed from the account. */
  onClosed(): void;
}

/** Services that need the files, processes or accounts of this computer. */
export type LocalHostServices = Pick<ExecutionHost, "outputFilePath" | "mcp" | "mcpApp" | "account" | "skills">;

/** One machine's threads, whether they run on this computer or another. Views only ever reach threads through this. */
export interface ConversationEndpoint {
  readonly environmentId: string;
  execute(command: ConversationCommand): Promise<CommandReceipt>;
  read(request: ReadConversationRequest): Promise<ReadConversationResult>;
  /** At least as new as anything this endpoint has already returned. */
  cursor(): number;
  watch(watcher: ConversationWatcher): () => void;
  /** Null when the threads run on another computer. */
  readonly local: LocalHostServices | null;
}
