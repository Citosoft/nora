import { useMemo } from "react";
import { View } from "react-native";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { spacing } from "@/theme/tokens";
import { filterConversations } from "@/state/conversationSearch";
import { useConversationList } from "@/hooks/useConversationList";
import { SidebarChatRow } from "./SidebarChatRow";
import { SidebarHeading, SidebarNote } from "./SidebarHeading";

interface SidebarSearchResultsProps {
  session: RuntimeSession | null;
  open: readonly ConversationSummary[];
  search: string;
  activeConversationId: string | null;
  onOpen: (conversationId: string) => void;
  onLongPress?: (summary: ConversationSummary) => void;
}

/** Matches from every workspace, including archived chats, which are only fetched once a search starts. */
export function SidebarSearchResults({ session, open, search, activeConversationId, onOpen, onLongPress }: SidebarSearchResultsProps) {
  const archivedList = useConversationList(session, true);
  const archived = archivedList.state.status === "ready" ? archivedList.state.value : [];
  const groups = useMemo(() => [{ title: "Chats", items: filterConversations(open, search) }, { title: "Archived", items: filterConversations(archived, search) }]
    .filter(({ items }) => items.length), [archived, open, search]);
  return (
    <View style={{ gap: spacing.md }}>
      {groups.map(({ title, items }) => (
        <View key={title}>
          <SidebarHeading title={title} />
          {items.map((summary) => <SidebarChatRow key={summary.conversation.id} summary={summary} selected={summary.conversation.id === activeConversationId} onOpen={onOpen} onLongPress={onLongPress} />)}
        </View>
      ))}
      {!groups.length ? <SidebarNote text={archivedList.state.status === "loading" ? "Searching…" : "No matching chats."} /> : null}
      {archivedList.state.status === "error" ? <SidebarNote text="Archived chats couldn't be searched." /> : null}
    </View>
  );
}
