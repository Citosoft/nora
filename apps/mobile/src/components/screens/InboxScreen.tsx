import { useCallback, useState } from "react";
import { RefreshControl, View } from "react-native";
import { router } from "expo-router";
import type { InboxCommand, InboxItem } from "@shared/types/inbox/inbox.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import { layout, spacing } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { mobileInboxSections } from "@/state/inbox";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { useInbox } from "@/hooks/useInbox";
import { useCommandRunner } from "@/hooks/useCommandRunner";
import { useNow } from "@/hooks/useNow";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { LoadFailure } from "@/components/runtimes/LoadFailure";
import { RequestCard } from "@/components/approvals/RequestCard";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { ListSection } from "@/components/common/ListSection";
import { NavButton } from "@/components/common/NavButton";
import { SectionHeader } from "@/components/common/SectionHeader";
import { StateView } from "@/components/common/StateView";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { InboxEntryRow } from "@/components/inbox/InboxEntryRow";
import { OrgApprovalCard } from "@/components/inbox/OrgApprovalCard";
import { OrgThreadCard } from "@/components/inbox/OrgThreadCard";

/** What needs you on this computer (approvals, questions, paused workflows), then what finished while you were away. */
export function InboxScreen({ runtimeId, inTab = false }: { runtimeId: string; inTab?: boolean }) {
  const lookup = useRuntimeSession(runtimeId);
  const session = lookup.status === "ready" ? lookup.session : null;
  const info = lookup.status === "ready" && lookup.snapshot.info.status === "ready" ? lookup.snapshot.info.value : null;
  const inbox = useInbox(session, capabilityGate(info, "inbox.read").enabled);
  const marks = capabilityGate(info, "inbox.update").enabled;
  const runner = useCommandRunner(session);
  const now = useNow();
  const [markError, setMarkError] = useState<string | null>(null);
  /** The request being answered; one at a time, so several waiting ones read as a list. Null folds them all. */
  const [openRequest, setOpenRequest] = useState<{ id: string | null } | null>(null);
  const refreshing = inbox.state.status === "ready" && inbox.state.refreshing;
  const apply = useCallback((command: InboxCommand) => {
    if (!session) return;
    setMarkError(null);
    session.client.updateInbox(command).then(inbox.refresh, (error: unknown) => setMarkError(errorMessage(error)));
  }, [session, inbox.refresh]);
  const openItem = useCallback((item: InboxItem) => {
    if (item.kind !== "request" && item.kind !== "outcome") return;
    if (marks && item.kind === "outcome" && !item.readAt) apply({ kind: "mark-read", itemIds: [item.id] });
    router.push(routes.conversation(runtimeId, item.conversation.id));
  }, [marks, apply, runtimeId]);
  return (
    <RuntimeScreen runtimeId={runtimeId} largeTitle title={() => "Inbox"} subtitle={(runtime) => runtime.name}
      back={inTab ? undefined : { label: "Chat", fallbackHref: routes.runtime(runtimeId) }}
      trailing={() => <NavButton icon="refresh" label="Refresh" busy={refreshing} onPress={inbox.refresh} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={inbox.refresh} />}>
      {(runtime: ConnectedRuntime) => {
        const state = inbox.state;
        const value = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
        const gate = capabilityGate(runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null, "actions.decide");
        const orgApprovalGate = capabilityGate(runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null, "org.approvals");
        const orgThreadGate = capabilityGate(runtime.snapshot.info.status === "ready" ? runtime.snapshot.info.value : null, "org.threads");
        const sections = value ? mobileInboxSections(value.items, now.toISOString()) : [];
        const requestIds = sections.flatMap((section) => section.items.flatMap((item) => item.kind === "request" ? [item.id] : []));
        const openId = openRequest && (openRequest.id === null || requestIds.includes(openRequest.id)) ? openRequest.id : requestIds[0] ?? null;
        return (
          <>
            {state.status === "loading" ? <StateView kind="loading" message="Checking your inbox…" /> : null}
            {state.status === "error" ? <LoadFailure snapshot={runtime.snapshot} title="Couldn't load your inbox" message={state.message} /> : null}
            {markError ? <Inset><Banner tone="danger" title="Couldn't update your inbox" message={markError} /></Inset> : null}
            {value && !value.full ? <Inset><Banner tone="neutral" title="Approvals and questions only" message="Update Nora Desktop on this computer to see finished work and workflows here too." /></Inset> : null}
            {value && !sections.length ? (
              <StateView kind="empty" icon="checkmark-done-circle-outline" title="You're all caught up"
                message="When an agent needs your approval or an answer, or finishes while you're away, it shows up here." />
            ) : null}
            {sections.map((section) => {
              const cards = section.items.flatMap((item) => {
                if (item.kind === "request") {
                  const open = item.id === openId;
                  return <RequestCard key={item.id} runtimeId={runtimeId} conversationId={item.conversation.id} request={item.request} runner={runner} gate={gate}
                    context={item.notice.who} onOpenConversation={() => openItem(item)}
                    fold={requestIds.length > 1 ? { folded: !open, onToggle: () => setOpenRequest({ id: open ? null : item.id }) } : undefined} />;
                }
                if (item.kind === "org-approval") {
                  return <OrgApprovalCard key={item.id} item={item} gate={orgApprovalGate} onRespond={async (request) => {
                    await runtime.session.client.respondOrgApproval(request);
                    inbox.refresh();
                  }} />;
                }
                if (item.kind === "org-thread") {
                  return <OrgThreadCard key={item.id} item={item} gate={orgThreadGate} onLoadHistory={(query) => runtime.session.client.readOrgThread(query)}
                    onReply={async (request) => {
                      await runtime.session.client.replyOrgThread(request);
                      inbox.refresh();
                    }} />;
                }
                return [];
              });
              const rows = section.items.flatMap((item) => item.kind === "request" || item.kind === "org-approval" || item.kind === "org-thread" ? []
                : <InboxEntryRow key={item.id} item={item} now={now} onOpen={openItem} onCommand={marks ? apply : undefined} />);
              return (
                <View key={section.id} style={{ gap: spacing.md }}>
                  <SectionHeader title={section.title} />
                  {cards.length ? <View style={{ gap: spacing.md, marginHorizontal: layout.gutter }}>{cards}</View> : null}
                  <ListSection separatorInset={layout.iconRowInset}>{rows}</ListSection>
                </View>
              );
            })}
          </>
        );
      }}
    </RuntimeScreen>
  );
}
