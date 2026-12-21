import { useState } from "react";
import { ChevronDown, ChevronRight, Users } from "lucide-react";
import { useInboxOpen } from "@/components/app/hooks/useInboxOpen";
import { useOrgSharedThreads } from "@/components/app/hooks/useOrgSharedThreads";
import { BotAvatar } from "@/components/app/shared/BotAvatar";

interface SidebarSharedThreadsProps {
  readonly collapsed: boolean;
}

/** Compact collapsible section in the threads sidebar listing organisation threads shared with the user. */
export function SidebarSharedThreads({ collapsed }: SidebarSharedThreadsProps) {
  const { org, threads } = useOrgSharedThreads(!collapsed);
  const inboxOpen = useInboxOpen();
  const [expanded, setExpanded] = useState(true);

  if (collapsed || !org || threads.length === 0) return null;

  return (
    <div className="shrink-0 border-t px-2 py-2">
      <button
        type="button"
        className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        {expanded ? <ChevronDown className="size-3 shrink-0" aria-hidden="true" /> : <ChevronRight className="size-3 shrink-0" aria-hidden="true" />}
        <Users className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">Shared with me</span>
        <span className="ml-auto tabular-nums">{threads.length}</span>
      </button>
      {expanded && (
        <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
          {threads.map((thread) => (
            <li key={thread.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted/60"
                onClick={() => inboxOpen.open({ kind: "org-thread", server: org.server, orgId: org.org.id, threadId: thread.id })}
              >
                {thread.botAvatar
                  ? <BotAvatar avatar={thread.botAvatar} size={16} />
                  : <Users className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
                <span className="min-w-0 flex-1 truncate text-foreground">{thread.title}</span>
                {thread.unreadCount > 0 && (
                  <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground tabular-nums">
                    {thread.unreadCount}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
