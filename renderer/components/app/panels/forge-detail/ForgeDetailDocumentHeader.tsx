import { GitBranch } from "lucide-react";
import {
  formatForgeDetailTimestamp,
  formatForgeReferenceNumber,
  resolveForgeStateBadge
} from "@/components/app/logic/forge-items/detail";
import { ReferencePill } from "@/components/app/shared/ReferencePill";
import type { ForgeDetailDocumentHeaderProps } from "@/components/app/types/forge-items/detail.types";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import { Badge } from "@/components/ui/badge";

/** Scrolling document header shared by Issue and Pull/Merge Request detail pages. */
export function ForgeDetailDocumentHeader({ detail, provider, diffSummary }: ForgeDetailDocumentHeaderProps) {
  const { item } = detail;
  const referenceNumber = formatForgeReferenceNumber(detail.kind, provider, item.number);
  const stateBadge = resolveForgeStateBadge(item.state, item.draft);
  const hasBranches = detail.kind === "pull_request" && Boolean(item.sourceBranch || item.targetBranch);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <ReferencePill icon={<ForgeProviderIcon provider={provider} className="size-3.5" />} title={item.webUrl}>
          <span className="sr-only">
            {provider === "gitlab" ? "GitLab" : "GitHub"} {detail.kind === "issue" ? "issue" : provider === "gitlab" ? "merge request" : "pull request"}{" "}
          </span>
          <span className="font-mono">{referenceNumber}</span>
        </ReferencePill>
        <Badge variant={stateBadge.variant}>{stateBadge.label}</Badge>
        {hasBranches && (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/60 bg-muted/35 px-2 py-0.5 font-mono text-[11px] text-foreground/85">
            <GitBranch className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{item.sourceBranch || "?"}</span>
            <span className="text-muted-foreground" aria-hidden="true">→</span>
            <span className="truncate">{item.targetBranch || "?"}</span>
          </span>
        )}
        {diffSummary && diffSummary.fileCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
            <span>{diffSummary.fileCount} {diffSummary.fileCount === 1 ? "file" : "files"}</span>
            <span className="text-emerald-600 dark:text-emerald-400">+{diffSummary.additions}</span>
            <span className="text-rose-600 dark:text-rose-400">-{diffSummary.deletions}</span>
          </span>
        )}
      </div>

      <h1 className="break-words text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {item.title}
      </h1>

      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground/85">{item.author || "Unknown author"}</span>
        <span> · Updated {formatForgeDetailTimestamp(item.updatedAt)}</span>
      </p>

      {detail.labels.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {detail.labels.map((label) => (
            <Badge key={label} variant="outline" className="max-w-52 truncate font-normal">
              {label}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
