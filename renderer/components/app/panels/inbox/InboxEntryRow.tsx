import { BellRing, CircleAlert, CircleCheck, CircleStop, Plug, Workflow } from "lucide-react";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import { ThreadAge } from "@/components/app/panels/threads/ThreadAge";
import { Button } from "@/components/ui/button";
import { RemoteComputerBadge } from "@/components/app/panels/remote-runtimes/RemoteComputerBadge";
import { inboxTarget } from "@shared/inbox/projection";
import { canOpenInboxItem, outcomeLabel, presentInboxEntry } from "@/components/app/logic/inbox/presentation";
import type { InboxEntryMarkProps, InboxEntryRowProps } from "@/components/app/types/inbox.types";
import { InboxItemMenu } from "./InboxItemMenu";

const TONE_CLASS = { default: "text-muted-foreground", warning: "text-amber-600 dark:text-amber-400", danger: "text-destructive" } as const;

function EntryMark({ item }: InboxEntryMarkProps) {
  if (item.kind === "outcome") return item.conversation.bot ? <BotAvatar avatar={item.conversation.bot.avatar} state={item.run.state === "failed" ? "failed" : "settled"} size={22} className="shrink-0" />
    : <span className="flex size-[22px] shrink-0 items-center justify-center"><NoraGlyph className="size-4" /></span>;
  const Icon = item.kind === "workflow" ? Workflow : item.kind === "alert" ? BellRing : Plug;
  return <span className="flex size-[22px] shrink-0 items-center justify-center rounded-md bg-muted"><Icon className="size-3.5 text-muted-foreground" aria-hidden="true" /></span>;
}

function OutcomeIcon({ item }: InboxEntryMarkProps) {
  const label = outcomeLabel(item);
  if (!label || item.kind !== "outcome") return null;
  const Icon = item.run.state === "failed" ? CircleAlert : item.run.state === "interrupted" ? CircleStop : CircleCheck;
  const color = item.run.state === "failed" ? "text-destructive" : item.run.state === "interrupted" ? "text-muted-foreground" : "text-green-700 dark:text-green-400";
  return <Icon role="img" aria-label={label} className={`size-3.5 shrink-0 ${color}`} />;
}

/** A finished thread, a workflow run or a connector: who or what, the news beneath, opened by clicking anywhere on the row. */
export function InboxEntryRow({ item, computer, now, actions }: InboxEntryRowProps) {
  const offline = computer?.online === false;
  const badge = computer && <RemoteComputerBadge name={computer.name} offline={!computer.online} />;
  if (item.kind === "workflow" && item.decision) {
    const request = item.decision;
    const answer = (approved: boolean) => actions.execute({ kind: "workflow-decision", requestId: request.id, approved });
    return <li className="space-y-2 px-3 py-3">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">{item.workflowName} · Expires {new Date(request.expiresAt).toLocaleString()}{badge}</p>
      <h3 className="text-sm font-medium">{request.title}</h3>
      <p className="whitespace-pre-wrap break-words text-sm">{request.message}</p>
      <div className="flex gap-2"><Button size="sm" disabled={offline} onClick={() => void answer(true)}>Approve</Button>
        <Button size="sm" variant="outline" disabled={offline} onClick={() => void answer(false)}>Reject</Button></div>
    </li>;
  }
  const entry = presentInboxEntry(item);
  const openable = canOpenInboxItem(item, computer);
  // Workflows and connections on another computer are dealt with there.
  const elsewhere = computer && inboxTarget(item).kind !== "thread" ? `Open Nora on ${computer.name} to see this` : undefined;
  const detail = [entry.detail, elsewhere].filter(Boolean).join(" · ");
  const unread = !item.readAt && item.kind !== "connector" && !(item.kind === "workflow" && item.status === "paused") && !(item.kind === "alert" && item.tier === "needs-you");
  return <li className="group flex items-center gap-2.5 px-3 py-2 hover:bg-muted/40">
    <button type="button" data-inbox-row aria-disabled={!openable} onClick={() => { if (openable) actions.open(item); }}
      aria-label={`${entry.title}${computer ? `, on ${computer.name}` : ""}${unread ? ", unread" : ""}`}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-sm text-left aria-disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <EntryMark item={item} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          {unread && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />}
          <span className={`truncate text-[12px] ${unread ? "font-semibold" : "font-medium"}`} title={entry.title}>{entry.title}</span>
          <OutcomeIcon item={item} />
        </span>
        {detail && <span className={`block truncate text-xs ${TONE_CLASS[entry.tone]}`} title={detail}>{detail}</span>}
      </span>
      {badge && <span className="min-w-0 max-w-[30%] shrink-0">{badge}</span>}
      <ThreadAge updatedAt={item.occurredAt} now={Date.parse(now)} />
    </button>
    {openable && entry.actionLabel !== "Open" && <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 px-2 text-xs" onClick={() => actions.open(item)}>{entry.actionLabel}</Button>}
    <InboxItemMenu item={item} computer={computer} now={now} actions={actions} />
  </li>;
}
