import { ExternalLink } from "lucide-react";
import { taskSourceDomain } from "@shared/tasks/taskSource";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { McpServerLogo } from "@/components/app/panels/settings/McpServerLogo";
import type { TaskSourceBadgeProps } from "@/components/app/types/tasks/taskSource.types";
import { cn } from "@/lib/utils";

/** Where a task came from: the originating system's icon, optionally its name, and a link back to the item. */
export function TaskSourceBadge({ source, variant, className }: TaskSourceBadgeProps) {
  const domain = taskSourceDomain(source);
  const logo = <McpServerLogo logo={domain ? { kind: "domain", domain } : undefined} size="small" />;
  const description = `From ${source.system}${source.externalId ? ` (${source.externalId})` : ""}`;

  if (variant === "icon") {
    return <span className={cn("inline-flex shrink-0", className)} title={description} aria-label={description} role="img">{logo}</span>;
  }

  const label = (
    <>
      {logo}
      <span className="truncate">{source.system}</span>
      {source.externalId && <span className="truncate font-mono text-[10px] opacity-70">{source.externalId}</span>}
    </>
  );
  const frame = "inline-flex min-w-0 max-w-full items-center gap-1.5 text-xs text-muted-foreground";

  if (variant === "link" && source.url) {
    const url = source.url;
    return (
      <button
        type="button"
        onClick={() => { void noraSystemClient.openExternalUrl(url); }}
        className={cn(frame, "rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
        title={`Open in ${source.system}`}
        aria-label={`${description}. Open in ${source.system}`}
      >
        {label}
        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
      </button>
    );
  }
  return <span className={cn(frame, className)} title={description}>{label}</span>;
}
