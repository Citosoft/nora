import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { LoadState } from "@shared/types/remote-access/client/loadState.types";

export interface ConversationHandle {
  state: LoadState<ConversationView>;
  olderHistory: { loading: boolean; error: string | null };
  loadOlder(): void;
  refresh(): void;
}
