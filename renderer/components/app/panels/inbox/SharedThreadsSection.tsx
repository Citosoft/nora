import { Users } from "lucide-react";
import { useInboxOpen } from "@/components/app/hooks/useInboxOpen";
import { useOrgSharedThreads } from "@/components/app/hooks/useOrgSharedThreads";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Button } from "@/components/ui/button";

/** Lists organisation threads shared with the user so they can revisit them even after reading all replies. */
export function SharedThreadsSection() {
  const { org, threads } = useOrgSharedThreads();
  const inboxOpen = useInboxOpen();

  if (!org || threads.length === 0) return null;

  return (
    <section aria-labelledby="inbox-shared-threads" className="space-y-2">
      <h2 id="inbox-shared-threads" className="flex items-center gap-2 px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Users className="size-3.5" aria-hidden="true" />
        Shared threads
        <span className="tabular-nums">{threads.length}</span>
      </h2>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {threads.map((thread) => (
          <li key={thread.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {thread.botAvatar
                  ? <BotAvatar avatar={thread.botAvatar} size={22} />
                  : <Users className="size-4 text-muted-foreground" aria-hidden="true" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-foreground">{thread.title}</p>
                  {thread.unreadCount > 0 && (
                    <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground tabular-nums">
                      {thread.unreadCount}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {thread.latestMessageAuthorName && thread.latestMessagePreview
                    ? `${thread.latestMessageAuthorName}: ${thread.latestMessagePreview}`
                    : `${thread.participants.length} participants`}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 shrink-0 text-xs"
              onClick={() => inboxOpen.open({ kind: "org-thread", server: org.server, orgId: org.org.id, threadId: thread.id })}
            >
              Open
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
