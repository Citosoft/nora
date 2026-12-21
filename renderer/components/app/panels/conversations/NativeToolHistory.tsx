import { useExperience } from "@/components/app/hooks/useExperience";
import { workSteps } from "../../logic/workSteps";
import { memo } from "react";
import { McpServerLogo } from "@/components/app/panels/settings/McpServerLogo";
import { Check, ChevronRight, CircleHelp, LoaderCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { summarizeToolHistory } from "@shared/conversations/toolHistory";
import { toolCallDisplay } from "@/components/app/logic/toolCallDisplay";
import type { McpServer } from "@shared/types/provider/mcp.types";
import type { NativeToolHistoryProps } from "@/components/app/types/nativeActivity.types";
import { toolStateLabel } from "@/components/app/logic/toolStateLabel";
import { NativeToolActivity } from "./NativeToolActivity";

const NO_SERVERS: readonly McpServer[] = [];

function sameToolHistoryProps(previous: NativeToolHistoryProps, next: NativeToolHistoryProps): boolean {
  return previous.servers === next.servers
    && previous.items.length === next.items.length
    && previous.items.every((item, index) => item === next.items[index]);
}

export const NativeToolHistory = memo(function NativeToolHistory({ items, servers }: NativeToolHistoryProps) {
  const work = useExperience() === "work";
  const displays = new Map(items.map((item) => [item, toolCallDisplay(item, servers ?? NO_SERVERS)]));
  const logos = [...new Map([...displays.values()].flatMap(({ connector }) => connector ? [[connector.name, connector]] : [])).values()].slice(0, 3);
  const summary = summarizeToolHistory(items, (item) => displays.get(item)?.label ?? item.label);
  const running = summary.state === "running";
  const Icon = running ? LoaderCircle : summary.state === "completed" ? Check : summary.state === "unconfirmed" ? CircleHelp : X;
  const status = toolStateLabel(summary.state);
  return <details className="group/tool-history text-sm text-muted-foreground" aria-label={work ? "Work steps" : "Turn tool history"}>
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
      <span className={cn("shrink-0", running && "motion-safe:animate-spin")}><Icon className="size-3.5" aria-hidden="true" /></span>
      {logos.map((connector) => <McpServerLogo key={connector.name} logo={connector.logo} size="small" />)}
      <span role="status" className={cn("min-w-0 truncate", running && "text-shimmer")}>{work ? workSteps(items) : summary.label}<span className="sr-only"> · {status}</span></span>
      {!work && running && <span className="shrink-0 text-xs">{summary.count} {summary.count === 1 ? "call" : "calls"}</span>}
      {summary.failedCount > 0 && <span className="shrink-0 text-xs text-destructive">{summary.failedCount} failed</span>}
      {!running && summary.state !== "failed" && <span className="shrink-0 text-xs">{status}</span>}
      {work && <span className="shrink-0 text-xs"><span className="group-open/tool-history:hidden">Show steps</span><span className="hidden group-open/tool-history:inline">Hide steps</span></span>}
      <ChevronRight className="ml-auto size-3.5 shrink-0 transition-transform group-open/tool-history:rotate-90" aria-hidden="true" />
    </summary>
    <div className="mt-1 space-y-0.5" aria-label="Tool call history">{items.map((item) => <NativeToolActivity key={item.id} item={item} display={displays.get(item)} />)}</div>
  </details>;
}, sameToolHistoryProps);
