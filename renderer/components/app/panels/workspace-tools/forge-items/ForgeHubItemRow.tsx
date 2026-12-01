import { CircleDot, GitPullRequest, GitPullRequestDraft } from "lucide-react";
import { formatForgeReferenceNumber } from "@/components/app/logic/forge-items/detail";
import { formatRelativeForgeAge } from "@/components/app/logic/forge-items/hub";
import { isDraftRequest } from "@/components/app/logic/forge-items/list";
import type { ForgeHubItemRowProps } from "@/components/app/types/forge-items/hub.types";
import { cn } from "@/lib/utils";

/** A single issue or request: state glyph, title, and a quiet metadata line; the only colour is the state glyph. */
export function ForgeHubItemRow({ kind, provider, item, nowMs, order, tone, onOpen }: ForgeHubItemRowProps) {
  const isRequest = kind === "pull_request";
  const draft = isRequest && isDraftRequest(item);
  const Icon = !isRequest ? CircleDot : draft ? GitPullRequestDraft : GitPullRequest;
  const iconTone = draft
    ? "text-muted-foreground"
    : isRequest
      ? "text-violet-600 dark:text-violet-400"
      : "text-emerald-600 dark:text-emerald-400";
  const refNumber = formatForgeReferenceNumber(kind, provider, item.number);
  const age = formatRelativeForgeAge(item.updatedAt, nowMs);

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      style={{ animationDelay: `${Math.min(order, 8) * 30}ms` }}
      className="pixel-rise-in group flex w-full min-w-0 items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <Icon className={cn("mt-[3px] size-3.5 shrink-0", iconTone)} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-foreground">{item.title}</span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {draft && (
            <>
              <span className="shrink-0">Draft</span>
              <span aria-hidden="true" className="text-muted-foreground/50">·</span>
            </>
          )}
          <span className="shrink-0 tabular-nums">{refNumber}</span>
          {item.author && (
            <>
              <span aria-hidden="true" className="text-muted-foreground/50">·</span>
              <span className="shrink-0 truncate">{item.author}</span>
            </>
          )}
          {isRequest && item.sourceBranch && (
            <>
              <span aria-hidden="true" className="text-muted-foreground/50">·</span>
              <span className="min-w-0 truncate font-mono text-[11px]">
                {item.sourceBranch}
                {item.targetBranch && <span className="text-muted-foreground/60"> → {item.targetBranch}</span>}
              </span>
            </>
          )}
        </span>
      </span>
      {age && (
        <span className={cn(
          "mt-px shrink-0 text-[11px] tabular-nums",
          tone === "attention" ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground/80"
        )}>
          {age}
        </span>
      )}
    </button>
  );
}
