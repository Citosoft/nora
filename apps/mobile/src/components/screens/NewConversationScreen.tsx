import { useComposerAttachments } from "@/hooks/useComposerAttachments";
import { useProviderPicker } from "@/hooks/useProviderPicker";
import { LoadFailure } from "@/components/runtimes/LoadFailure";
import { ProviderPicker } from "@/components/chat/ProviderPicker";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import type { RemoteProject } from "@shared/types/remote-access/runtimeApi.types";
import type { LoadState } from "@shared/types/remote-access/client/loadState.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { draftKeys } from "@/drafts/draftStore";
import { isReconnecting } from "@/state/connectionHealth";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { titleFromInstruction } from "@/state/conversationTitle";
import { useCommandRunner } from "@/hooks/useCommandRunner";
import { useChatBarOverlap } from "@/hooks/useChatBarOverlap";
import { useDraft } from "@/hooks/useDraft";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { usePreferences } from "@/hooks/usePreferences";
import { useProjects } from "@/hooks/useProjects";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useStartConversation } from "@/hooks/useStartConversation";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { ResumeChats } from "@/components/conversations/ResumeChats";
import { UnsentConversationRow } from "@/components/conversations/UnsentConversationRow";
import { AskBot } from "@/components/bots/AskBot";
import { Composer } from "@/components/chat/Composer";
import { DockedArea } from "@/components/chat/DockedArea";
import { ComputerPill } from "@/components/shell/ComputerPill";
import { ConversationShell } from "@/components/shell/ConversationShell";
import { StartNotices } from "@/components/shell/StartNotices";
import type { OutgoingMessage } from "@/types/composer.types";
import { messageLabel } from "@shared/conversations/messageAttachments";

/** Where the app opens: an empty chat with a prompt, the chats to pick up again and the composer. */
export function NewConversationScreen({ runtimeId, initialProjectId }: { runtimeId: string; initialProjectId: string | null }) {
  const lookup = useRuntimeSession(runtimeId);
  const { state, refresh } = useProjects(lookup.status === "ready" ? lookup.session : null);
  const { preferences, update } = usePreferences();
  const [choice, setChoice] = useState<string | null>(initialProjectId);
  const projects = state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : [];
  const find = (id: string | null | undefined) => projects.find((project) => project.id === id);
  const selected = find(choice) ?? find(preferences.lastProjectIds[runtimeId]) ?? projects[0] ?? null;
  const select = (projectId: string): void => {
    setChoice(projectId);
    void update((current) => ({ ...current, lastProjectIds: { ...current.lastProjectIds, [runtimeId]: projectId } }));
  };
  return (
    <ConversationShell runtimeId={runtimeId} activeConversationId={null}
      center={<ComputerPill runtimeId={runtimeId} workspace={{ workspaces: projects, selected, onSelect: select }} />}>
      {lookup.status === "ready" ? (
        <NewConversationForm key={runtimeId} runtime={{ session: lookup.session, snapshot: lookup.snapshot, name: lookup.name }} runtimeId={runtimeId}
          projects={projects} projectsState={state} selectedProject={selected} onRetryProjects={refresh} />
      ) : null}
    </ConversationShell>
  );
}

interface NewConversationFormProps {
  runtime: ConnectedRuntime;
  runtimeId: string;
  projects: readonly RemoteProject[];
  projectsState: LoadState<RemoteProject[]>;
  selectedProject: RemoteProject | null;
  onRetryProjects: () => void;
}

function NewConversationForm({ runtime, runtimeId, projects, projectsState, selectedProject, onRetryProjects }: NewConversationFormProps) {
  const styles = useThemedStyles(createStyles);
  const wide = useIsWideLayout();
  const overlap = useChatBarOverlap(runtime);
  const [dockHeight, setDockHeight] = useState(0);
  const runner = useCommandRunner(runtime.session);
  const { start, retry, unsent, error } = useStartConversation(runner, runtimeId);
  const [instruction, setInstruction] = useDraft(draftKeys.newChat(runtimeId));
  const info = runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null;
  const createGate = capabilityGate(info, "conversations.create");
  const sendGate = capabilityGate(info, "messages.send");
  const attachments = useComposerAttachments(runtime.session.client, capabilityGate(info, "messages.attachments"));
  const pickerEnabled = capabilityGate(info, "providers.configure").enabled;
  const picker = useProviderPicker(runtime.session, selectedProject?.id ?? null, pickerEnabled);
  const disabledReason = !createGate.enabled || !sendGate.enabled ? createGate.reason ?? sendGate.reason
    : !selectedProject && isReconnecting(runtime.snapshot) ? `Waiting for ${runtime.name} to reconnect.`
    : projectsState.status === "loading" ? "Loading workspaces…"
    : projectsState.status === "error" && !selectedProject ? "Workspaces couldn't be loaded from this computer."
    : !selectedProject ? "Add a workspace in Nora Desktop to start chatting here." : picker.problem;

  const submit = async (message: OutgoingMessage): Promise<void> => {
    if (disabledReason || !selectedProject) return;
    await start({ projectId: selectedProject.id, title: titleFromInstruction(messageLabel(message.instruction, message)), message, ...(pickerEnabled && picker.value ? { provider: picker.value } : {}) });
  };
  return (
    <DockedArea onDockHeight={setDockHeight} dock={
      <Composer attachments={attachments} draft={instruction} onDraftChange={setInstruction} onSend={submit} disabledReason={disabledReason} placeholder="Ask Nora"
        context={pickerEnabled ? <ProviderPicker providers={picker.providers} value={picker.value} onChange={picker.onChange}
          problem={projectsState.status === "ready" ? picker.problem : null} onRefresh={picker.refresh}
            usage={capabilityGate(info, "providers.usage").enabled ? { session: runtime.session, runtimeId } : undefined} /> : undefined} />
    }>
      <ScrollView style={{ marginTop: -overlap }} contentContainerStyle={[styles.content, { paddingTop: overlap + spacing.md, paddingBottom: dockHeight + spacing.md }]} scrollIndicatorInsets={{ top: overlap, bottom: dockHeight }} keyboardShouldPersistTaps="handled">
        <View style={styles.notices}><StartNotices /></View>
        <View style={styles.hero}>
          <Text style={styles.heading} accessibilityRole="header">What shall we work on?</Text>
        </View>
        {/* On wide windows the same bots and chats are already listed beside this screen. */}
        {wide ? null : <>
          {capabilityGate(info, "bots.chat").enabled ? <AskBot session={runtime.session} runtimeId={runtimeId} /> : null}
          <ResumeChats session={runtime.session} runtimeId={runtimeId} projects={projects} />
        </>}
        <View style={styles.notices}>
          {projectsState.status === "error"
            ? <LoadFailure snapshot={runtime.snapshot} title="Couldn't load workspaces" message={projectsState.message} onRetry={onRetryProjects} /> : null}
          {error ? <Inset><Banner tone="danger" title="Chat hasn't started" message={error} /></Inset> : null}
          {unsent.map((command) => <UnsentConversationRow key={command.key} command={command} sending={runner.inFlight.has(command.key)}
            onRetry={() => void retry(command)} onDiscard={() => void runner.discard(command.key)} />)}
        </View>
      </ScrollView>
    </DockedArea>
  );
}

const createStyles = (theme: Theme) => ({
  content: { flexGrow: 1, width: "100%" as const, maxWidth: layout.chatColumnWidth, alignSelf: "center" as const },
  hero: { flexGrow: 1, alignItems: "center" as const, justifyContent: "center" as const, padding: spacing.xxl },
  heading: { ...type.display, color: theme.colors.text, textAlign: "center" as const },
  notices: { gap: spacing.sm }
});
