import type { ProviderBinding, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { SideChatExcerpt } from "@shared/types/conversation/sideChat.types";
import type { ConversationClient } from "./conversationClient.types";

export interface SideChatDrawerProps {
  open: boolean;
  client: ConversationClient;
  parentConversationId: string | null;
  parentTitle: string | null;
  workspace: WorkspaceRef;
  provider: ProviderBinding | null;
  role: RoleSelection | null;
  recentMessages: readonly SideChatExcerpt[];
  pendingPrompt: { id: number; text: string } | null;
  onConsumePendingPrompt: () => void;
  onPromoteToThread?: (conversationId: string) => void;
  onClose: () => void;
}
