import { useMemo, useState } from "react";
import { View } from "react-native";
import type { ThreadListProps } from "@/types/sidebar.types";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ChatActionTarget } from "@/types/chatActions.types";
import { spacing } from "@/theme/tokens";
import { haptics } from "@/platform/haptics";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { chatSections, isUnfinished } from "@/state/chatSections";
import { filterByProject } from "@/state/conversationSearch";
import { useNow } from "@/hooks/useNow";
import { useProjects } from "@/hooks/useProjects";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { SidebarChatRow } from "@/components/sidebar/SidebarChatRow";
import { SidebarHeading, SidebarNote } from "@/components/sidebar/SidebarHeading";
import { SidebarSearchResults } from "@/components/sidebar/SidebarSearchResults";
import { WorkspaceFilter } from "@/components/sidebar/WorkspaceFilter";
import { ChatActions } from "./ChatActions";

/** A computer's chats grouped by what needs you and when, or the matches while searching. Shared by the Threads tab and the sidebar. */
export function ThreadList({ runtimeId, state, search, activeConversationId = null, projectId, onProject, onOpen }: ThreadListProps) {
  const now = useNow();
  const lookup = useRuntimeSession(runtimeId);
  const session = lookup.status === "ready" ? lookup.session : null;
  const info = lookup.status === "ready" && lookup.snapshot.info.status === "ready" ? lookup.snapshot.info.value : null;
  const projects = useProjects(session).state;
  const [target, setTarget] = useState<ChatActionTarget | null>(null);
  const summaries = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  // A bot's direct chat lives under Bots rather than among the chats.
  const chats = useMemo(() => (summaries ?? []).filter(({ conversation }) => !conversation.direct), [summaries]);
  const sections = useMemo(() => chatSections(filterByProject(chats, projectId), now), [chats, now, projectId]);
  const projectList = projects.status === "ready" ? projects.value : [];
  const openActions = capabilityGate(info, "conversations.update").enabled ? (summary: ConversationSummary): void => {
    haptics.select();
    setTarget({ conversation: summary.conversation, busy: isUnfinished(summary) });
  } : undefined;
  return (
    <View style={{ gap: spacing.sm }}>
      {search.trim() ? <SidebarSearchResults session={session} open={chats} search={search} activeConversationId={activeConversationId} onOpen={onOpen} onLongPress={openActions} /> : (
        <>
          {projectList.length > 1 ? <SidebarHeading title="Chats" action={<WorkspaceFilter workspaces={projectList} selectedId={projectId} onSelect={onProject} />} /> : null}
          {state.status === "loading" ? <SidebarNote text="Loading…" /> : null}
          {state.status === "error" ? <SidebarNote text={state.message} /> : null}
          {state.status !== "loading" && !sections.length ? <SidebarNote text="No chats yet." /> : null}
          {sections.map((section) => (
            <View key={section.id}>
              <SidebarHeading title={section.title} />
              {section.items.map((item) => <SidebarChatRow key={item.conversation.id} summary={item} selected={item.conversation.id === activeConversationId} onOpen={onOpen} onLongPress={openActions} />)}
            </View>
          ))}
        </>
      )}
      {session ? <ChatActions session={session} target={target} onClose={() => setTarget(null)} /> : null}
    </View>
  );
}
