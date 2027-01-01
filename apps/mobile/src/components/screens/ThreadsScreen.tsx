import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { Redirect, router } from "expo-router";
import { layout, spacing } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { useConversationList } from "@/hooks/useConversationList";
import { useCurrentRuntime } from "@/hooks/useCurrentRuntime";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { NavButton } from "@/components/common/NavButton";
import { SearchField } from "@/components/common/SearchField";
import { ThreadList } from "@/components/conversations/ThreadList";
import { CurrentRuntime } from "@/components/runtimes/CurrentRuntime";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { ComputerMenu } from "@/components/shell/ComputerMenu";

/** Where the app opens: the chats on the computer in use. Wide windows list them in the sidebar, so those open a new chat instead. */
export function ThreadsScreen() {
  const wide = useIsWideLayout();
  return (
    <CurrentRuntime title="Threads">
      {(runtimeId) => wide ? <Redirect href={routes.runtime(runtimeId)} /> : <Threads key={runtimeId} runtimeId={runtimeId} />}
    </CurrentRuntime>
  );
}

function Threads({ runtimeId }: { runtimeId: string }) {
  const { select } = useCurrentRuntime();
  const lookup = useRuntimeSession(runtimeId);
  const { state, refresh } = useConversationList(lookup.status === "ready" ? lookup.session : null);
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  return (
    <>
      <RuntimeScreen runtimeId={runtimeId} largeTitle title={() => "Threads"} subtitle={(runtime) => runtime.name}
        leading={(
        <ComputerMenu label="Switch computer" currentRuntimeId={runtimeId} onPick={select}>
          {(toggle) => <NavButton icon="desktop-outline" label="Switch computer" onPress={toggle} />}
        </ComputerMenu>
      )}
        trailing={() => <NavButton icon="create-outline" label="New chat" onPress={() => router.push(routes.newConversation(runtimeId, projectId))} />}
        refreshControl={<RefreshControl refreshing={state.status === "ready" && state.refreshing} onRefresh={refresh} />}>
        {() => (
          <>
            <View style={{ paddingHorizontal: layout.gutter }}><SearchField value={search} onChange={setSearch} placeholder="Search chats" /></View>
            <View style={{ paddingHorizontal: spacing.sm }}>
              <ThreadList runtimeId={runtimeId} state={state} search={search} projectId={projectId} onProject={setProjectId}
                onOpen={(conversationId) => router.push(routes.conversation(runtimeId, conversationId))} />
            </View>
          </>
        )}
      </RuntimeScreen>
    </>
  );
}
