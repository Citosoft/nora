import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { ComputerReport } from "@/types/dashboard.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { describeReachability } from "@shared/remote-access/client/probeRuntime";
import { resumableChats } from "@/state/chatSections";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { needsYouLabel, reportChats } from "@/state/dashboard";
import { useConversationList } from "@/hooks/useConversationList";
import { useProjects } from "@/hooks/useProjects";
import { useRuntimeReachability } from "@/hooks/useRuntimeReachability";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { ConversationRow } from "@/components/conversations/ConversationRow";
import { ComputerSummary } from "@/components/runtimes/ComputerSummary";
import { ComputerBots } from "./ComputerBots";

interface ComputerCardProps {
  runtime: RuntimeDirectoryEntry;
  now: Date;
  onReport: (runtimeId: string, report: ComputerReport) => void;
}

const shownChats = 3;

/** One computer on the dashboard: its status, what is waiting for you there, its bots and the chats most likely to be wanted next. */
export function ComputerCard({ runtime, now, onReport }: ComputerCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const id = runtime.installationId;
  const { reachability, recheck } = useRuntimeReachability(runtime);
  const online = reachability.status === "online";
  const checking = reachability.status === "checking";
  const lookup = useRuntimeSession(id);
  const session = online && lookup.status === "ready" ? lookup.session : null;
  const { state } = useConversationList(session);
  const projects = useProjects(session);
  const summaries = state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : [];
  const { needsYou, running } = reportChats(summaries);
  const status: ComputerReport["status"] = online ? state.status === "loading" ? "checking" : "online" : checking ? "checking" : "offline";

  useEffect(() => {
    onReport(id, status === "online" ? { status, needsYou, running } : { status });
  }, [id, needsYou, onReport, running, status]);

  const projectList = projects.state.status === "ready" ? projects.state.value : [];
  const info = lookup.status === "ready" && lookup.snapshot.info.status === "ready" ? lookup.snapshot.info.value : null;
  const detail = online && running ? `${running} running` : null;
  return (
    <View style={styles.computer}>
    <ListSection separatorInset={layout.rowIconInset}>
      <Pressable accessibilityRole="button" accessibilityLabel={[runtime.name, describeReachability(reachability), detail].filter(Boolean).join(", ")}
        accessibilityHint="Starts a new chat on this computer" onPress={() => router.push(routes.runtime(id))} style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
        <ComputerSummary runtime={runtime} reachability={reachability} detail={detail} />
        {online ? <Icon name="create-outline" size={22} color={colors.text} /> : null}
      </Pressable>
      {online && needsYou ? <ListRow title={needsYouLabel(needsYou)} leading={<View style={styles.icon}><Icon name="file-tray-outline" size={22} color={colors.tones.attention.solid} /></View>}
        accessory="chevron" accessibilityHint="Opens the inbox" onPress={() => router.push(routes.inbox(id))} /> : null}
      {!online && !checking ? <ListRow title="Check again" centered onPress={recheck} /> : null}
    </ListSection>
    {session && capabilityGate(info, "bots.chat").enabled ? <ComputerBots session={session} runtimeId={id} summaries={summaries} canManage={capabilityGate(info, "bots.manage").enabled} /> : null}
    <ListSection separatorInset={layout.rowDotInset} header={online && summaries.length ? "Chats" : undefined}>
      {online ? resumableChats(summaries, now, shownChats).map((summary) => <ConversationRow key={summary.conversation.id} summary={summary} now={now}
        projectName={projectList.find((project) => project.id === summary.conversation.workspace.projectId)?.name ?? null}
        onOpen={(conversationId) => router.push(routes.conversation(id, conversationId))} />) : null}
      {online && state.status === "error" ? <ListRow title="Couldn't load chats" subtitle={state.message} /> : null}
    </ListSection>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  computer: { gap: spacing.xl },
  header: { minHeight: 64, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, paddingHorizontal: layout.gutter, paddingVertical: spacing.md },
  icon: { width: layout.rowIcon, alignItems: "center" as const },
  pressed: { backgroundColor: theme.colors.pressed }
});
