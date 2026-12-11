import type { ConversationRun } from "@shared/types/conversation/contracts.types";
import type { ThreadPreferences } from "@shared/types/personalization/threads.types";

export interface FollowUpSteerCheckInput {
  followUp: ThreadPreferences["followUp"];
  nativeSteering: boolean;
  active: ConversationRun | null | undefined;
  hasPendingRequests?: boolean;
}
