import {
  AlertTriangle,
  Ban,
  Bot,
  CalendarDays,
  Check,
  CircleDot,
  Clock,
  FileText,
  GitBranch,
  GitPullRequest,
  Inbox,
  ListChecks,
  ListPlus,
  Mail,
  MessageCircle,
  MessagesSquare,
  MoreHorizontal,
  Reply,
  SquarePen
} from "lucide-react";
import { focusMailReplyPrompt, focusTaskContext, focusThreadDraftPrompt } from "@/components/app/logic/workspace-home/review";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import type { FocusItem, FocusItemRowProps } from "@/components/app/types/workspace-home/focus.types";
import { Button } from "@/components/ui/button";
import { PopoverMenu, PopoverMenuItem } from "@/components/ui/popover-menu";
import { RemoteComputerBadge } from "../remote-runtimes/RemoteComputerBadge";
import { ThreadAge } from "../threads/ThreadAge";

function itemIcon(target: FocusItem["target"]) {
  if (target.kind === "external") {
    switch (target.category) {
      case "pr": return GitPullRequest;
      case "issue": return CircleDot;
      case "chat": return MessageCircle;
      case "deploy": return AlertTriangle;
      case "git": return GitBranch;
      case "note": return FileText;
    }
  }
  return { task: ListChecks, agenda: CalendarDays, mail: Mail, inbox: Inbox, row: MessagesSquare }[target.kind];
}

export function FocusItemRow({
  item,
  now,
  workspaceName,
  actionWorkspaceId,
  bots,
  onActivate,
  onNewThread,
  onDelegateBot,
  onAddTask,
  onDone,
  onSnooze,
  onMute
}: FocusItemRowProps) {
  const Icon = itemIcon(item.target);
  const workspaceId = item.workspaceId;
  const targetWorkspace = workspaceId ?? actionWorkspaceId;
  const isWaiting = item.bucket === "waiting";
  const hasActions = Boolean(
    (onNewThread && workspaceId && workspaceName)
    || (item.target.kind === "mail" && onNewThread && targetWorkspace)
    || (onAddTask && workspaceId && workspaceName)
    || (onDelegateBot && targetWorkspace && bots.length > 0)
  );

  return (
    <div className="group flex items-start gap-1 border-b pr-2 last:border-0 hover:bg-muted/40">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className="flex w-full min-w-0 gap-3 px-4 py-3 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() => onActivate(item)}
        >
          <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 break-words text-sm font-medium">{item.title}</span>
              {item.at && item.target.kind !== "agenda" && <ThreadAge updatedAt={item.at} now={now} className="text-xs text-muted-foreground" />}
            </span>
            {item.reason && <span className="block break-words text-xs leading-relaxed text-muted-foreground">{item.reason}</span>}
            <span className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground"><span className="truncate">{item.source}</span>
              {item.computer && <RemoteComputerBadge name={item.computer.name} offline={!item.computer.online} />}</span>
            {item.target.kind === "mail" && !item.target.url && (
              <span className="block truncate text-xs text-primary">Copy for email search · {item.target.lookup}</span>
            )}
          </span>
        </button>
        {hasActions && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2.5 pl-11">
            {onNewThread && workspaceId && workspaceName && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-6 max-w-full gap-1.5 px-2 text-xs font-normal"
                aria-label={`${isWaiting ? "Follow up" : "New thread"} in ${workspaceName} for ${item.title}`}
                onClick={() => onNewThread(workspaceId, focusThreadDraftPrompt(item))}
              >
                <SquarePen className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{isWaiting ? "Follow up" : "New thread"} · {workspaceName}</span>
              </Button>
            )}
            {item.target.kind === "mail" && onNewThread && targetWorkspace && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 gap-1.5 px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
                aria-label={`Draft email reply for ${item.title}`}
                onClick={() => onNewThread(targetWorkspace, focusMailReplyPrompt(item))}
              >
                <Reply className="size-3 shrink-0" aria-hidden="true" />
                <span>Draft reply</span>
              </Button>
            )}
            {onAddTask && workspaceId && workspaceName && item.target.kind !== "task" && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 gap-1.5 px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
                aria-label={`Add task in ${workspaceName} for ${item.title}`}
                onClick={() => onAddTask(workspaceId, focusTaskContext(item))}
              >
                <ListPlus className="size-3 shrink-0" aria-hidden="true" />
                <span>Add task</span>
              </Button>
            )}
            {onDelegateBot && targetWorkspace && bots.length > 0 && (
              <PopoverMenu
                align="start"
                label={`Delegate ${item.title} to a bot`}
                trigger={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 gap-1.5 px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
                    aria-label={`Delegate ${item.title} to a bot`}
                  >
                    <Bot className="size-3 shrink-0" aria-hidden="true" />
                    <span>Delegate</span>
                  </Button>
                }
              >
                {bots.map((bot) => (
                  <PopoverMenuItem
                    key={bot.id}
                    onSelect={() => onDelegateBot(targetWorkspace, bot.id, focusThreadDraftPrompt(item))}
                  >
                    <BotAvatar avatar={bot.avatar} size={16} className="shrink-0" />
                    <span className="truncate">{bot.name}</span>
                  </PopoverMenuItem>
                ))}
              </PopoverMenu>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex shrink-0 items-center gap-0.5">
        <Button
          variant="ghost"
          size="icon"
          className="size-7 text-muted-foreground hover:text-foreground"
          tooltip="Mark done"
          aria-label={`Mark ${item.title} done`}
          onClick={() => onDone(item)}
        >
          <Check className="size-3.5" aria-hidden="true" />
        </Button>
        <PopoverMenu
          align="end"
          label={`More triage options for ${item.title}`}
          trigger={
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-foreground"
              tooltip="Snooze or mute"
              aria-label={`Snooze or mute ${item.title}`}
            >
              <MoreHorizontal className="size-3.5" aria-hidden="true" />
            </Button>
          }
        >
          <PopoverMenuItem onSelect={() => onSnooze(item, "later")}>
            <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Snooze · Later today (+3h)</span>
          </PopoverMenuItem>
          <PopoverMenuItem onSelect={() => onSnooze(item, "tomorrow")}>
            <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Snooze · Tomorrow morning</span>
          </PopoverMenuItem>
          <PopoverMenuItem onSelect={() => onSnooze(item, "next-week")}>
            <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>Snooze · Next week</span>
          </PopoverMenuItem>
          <PopoverMenuItem destructive onSelect={() => onMute(item)}>
            <Ban className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Not important (suggest less like this)</span>
          </PopoverMenuItem>
        </PopoverMenu>
      </div>
    </div>
  );
}
