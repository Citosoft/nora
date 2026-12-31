import { layout } from "@/theme/tokens";
import { useMemo } from "react";
import { router } from "expo-router";
import type { RemoteProject } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { routes } from "@/navigation/routes";
import { resumableChats } from "@/state/chatSections";
import { useConversationList } from "@/hooks/useConversationList";
import { useNow } from "@/hooks/useNow";
import { ListSection } from "@/components/common/ListSection";
import { ConversationRow } from "./ConversationRow";

const shownChats = 3;

/** The few chats most likely to be wanted next, under the new-chat prompt; the sidebar has the rest. */
export function ResumeChats({ session, runtimeId, projects }: { session: RuntimeSession; runtimeId: string; projects: readonly RemoteProject[] }) {
  const { state } = useConversationList(session);
  const now = useNow();
  const chats = useMemo(() => resumableChats(state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : [], now, shownChats), [now, state]);
  return (
    <ListSection separatorInset={layout.rowDotInset} header="Pick up where you left off">
      {chats.map((summary) => <ConversationRow key={summary.conversation.id} summary={summary} now={now}
        projectName={projects.find(({ id }) => id === summary.conversation.workspace.projectId)?.name ?? null}
        onOpen={(conversationId) => router.replace(routes.conversation(runtimeId, conversationId))} />)}
    </ListSection>
  );
}
