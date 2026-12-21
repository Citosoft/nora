import type { BotAvatar } from "@shared/types/bots/bots.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { SharedThreadLink, SharedThreadMessage, SharedThreadSummary } from "@shared/types/org-server/threads.types";

export interface LocalSharedThreadTarget {
  readonly server: string;
  readonly orgId: string;
  readonly threadId: string;
}

export interface PendingThreadShare {
  readonly text: string;
  readonly mentionedMembers: readonly OrgMember[];
}

export interface LocalSharedThreadState {
  readonly link: SharedThreadLink | null;
  readonly thread: SharedThreadSummary | null;
  readonly messages: readonly SharedThreadMessage[];
  readonly unfedMessages: readonly SharedThreadMessage[];
  readonly busy: boolean;
  readonly error: string | null;
  shareAndPost(text: string, mentionedMembers: readonly OrgMember[]): Promise<boolean>;
  postHumanMessage(text: string, mentionedMembers: readonly OrgMember[]): Promise<boolean>;
  addParticipants(userIds: readonly string[]): Promise<boolean>;
  removeParticipant(userId: string): Promise<boolean>;
  markModelFed(upToSeq: number): Promise<void>;
  stopSharing(): Promise<void>;
  markRead(): Promise<void>;
}

export interface LocalSharedThreadBotInfo {
  readonly name: string;
  readonly avatar: BotAvatar | null;
}
