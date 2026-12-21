import { AttentionTrayRow } from "@/components/app/panels/threads/AttentionTrayRow";
import { InboxOrgApprovalRow } from "@/components/app/panels/inbox/InboxOrgApprovalRow";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import { Button } from "@/components/ui/button";
import { NeedsYouCard } from "./NeedsYouCard";
import type { InboxActions } from "@/components/app/types/inbox.types";
import type { AttentionToastsState } from "@/components/app/types/attentionToasts.types";
import type { NeedsYouModel, WorkHomeOpen } from "@/components/app/types/work-home/workHome.types";

interface NeedsYouSectionProps {
  needsYou: NeedsYouModel;
  /** Questions waiting in this workspace's threads, answered right here. */
  requests: AttentionToastsState;
  actions: InboxActions;
  now: number;
  onOpen(entry: WorkHomeOpen): void;
  onOpenInbox(): void;
}

/** Everything waiting on the user: thread questions answered inline, organisation approvals, and items that open where they are handled. */
export function NeedsYouSection({ needsYou, requests, actions, now, onOpen, onOpenInbox }: NeedsYouSectionProps) {
  const count = requests.toasts.length + needsYou.approvals.length + needsYou.cards.length;
  if (!count) return null;
  const iso = new Date(now).toISOString();
  return <section aria-labelledby="work-home-needs-you">
    <WorkspaceHomeHeading id="work-home-needs-you" count={count + needsYou.hidden} tone="attention"
      action={needsYou.hidden > 0 && <Button size="sm" variant="ghost" onClick={onOpenInbox}>See all in Inbox</Button>}>Needs you</WorkspaceHomeHeading>
    <ul className="divide-y overflow-hidden rounded-xl border border-amber-500/40 bg-amber-500/5">
      {requests.toasts.map((toast) => <AttentionTrayRow key={toast.request.id} toast={toast} onRespond={(response) => requests.respond(toast, response)} onOpen={() => requests.open(toast)} />)}
      {needsYou.approvals.map((item) => <InboxOrgApprovalRow key={item.id} item={item} now={iso} actions={actions} />)}
      {needsYou.cards.map((card) => <NeedsYouCard key={card.id} card={card} now={now} onOpen={onOpen} />)}
    </ul>
  </section>;
}
