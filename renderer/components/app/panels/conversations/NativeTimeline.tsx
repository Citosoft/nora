import { memo, useMemo } from "react";
import { Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { toolStateLabel } from "@/components/app/logic/toolStateLabel";
import { NativeMessage } from "./NativeMessage";
import { NativeMilestone } from "./NativeMilestone";
import type { NativeTimelineProps } from "@/components/app/types/nativePanels.types";
import { NativeReview } from "./NativeReview";
import { NativeToolHistory } from "./NativeToolHistory";
import { buildNativeTimeline } from "@/components/app/logic/nativeTimeline";
import { NativeFileChanges } from "./NativeFileChanges";
import { NativePlan } from "./NativePlan";
import { NativeTurnTime } from "./NativeTurnTime";
import { NativeReasoning } from "./NativeReasoning";
import { NativeTurnStatus } from "./NativeTurnStatus";
import { ConnectorSignInCard } from "./ConnectorSignInCard";
import { NativeAskBotCard } from "./NativeAskBotCard";
import { NativeMemoryLine } from "./NativeMemoryLine";
import { McpAppEntry } from "./mcp-app/McpAppEntry";
import { ToolImageEntry } from "./ToolImageEntry";
import type { NativeTimelineEntry } from "@/components/app/types/nativeActivity.types";

const NO_RUNS: NonNullable<NativeTimelineProps["runs"]> = [];

function renderItem(item: Extract<NativeTimelineEntry, { kind: "item" }>["item"], continued: boolean, { onLinkClick, connectors = null, mentions, pins, fork, turnUndo, onQuickReply }: Pick<NativeTimelineProps, "onLinkClick" | "connectors" | "mentions" | "pins" | "fork" | "turnUndo" | "onQuickReply">) {
  switch (item.kind) {
    case "message": return <NativeMessage key={item.id} item={item} onLinkClick={onLinkClick} pins={pins} fork={fork} mentions={mentions} onQuickReply={onQuickReply} actions={continued ? "overlay" : "inline"} />;
    case "milestone": return <NativeMilestone key={item.id} item={item} />;
    case "plan": return <NativePlan key={item.id} item={item} />;
    case "changes": return <NativeFileChanges key={item.id} item={item} />;
    case "subagent": return <p key={item.id} className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
        <Users className="size-3.5 shrink-0" aria-hidden="true" /><span className={cn("truncate", item.state === "running" && "text-shimmer")}>{item.label}</span><span className="shrink-0 text-xs">· {toolStateLabel(item.state)}</span></p>;
    case "review": return <NativeReview key={item.id} item={item} undo={turnUndo} />;
    case "connector-sign-in": return <ConnectorSignInCard key={item.id} item={item} connectors={connectors} />;
  }
}

export const NativeTimeline = memo(function NativeTimeline({ items, runs = NO_RUNS, onLinkClick, connectors, mentions, resolveBot, onOpenThread, mcpApps, toolOutputs, onOpenOutput, pins, fork, turnUndo, onQuickReply }: NativeTimelineProps) {
  const rows = useMemo(() => buildNativeTimeline(items, runs), [items, runs]);
  const lastMessageId = useMemo(() => {
    for (let index = rows.length - 1; index >= 0; index--) {
      const entry = rows[index].entry;
      if (entry.kind === "item" && entry.item.kind === "message") return entry.item.id;
    }
    return null;
  }, [rows]);
  // Rows sit 20px apart, except an agent message that runs straight on from the previous one in its turn.
  return <div>{rows.map(({ key, entry, timing, activity, continued }, index) => <div key={key} className={cn("space-y-5", index > 0 && (rows[index - 1].continued ? "mt-2" : "mt-5"))}>
      {entry.kind === "tools" ? <NativeToolHistory items={entry.items} servers={connectors?.summary.status === "ready" ? connectors.summary.servers : undefined} />
        : entry.kind === "reasoning" ? <NativeReasoning items={entry.items} />
        : entry.kind === "ask" ? <NativeAskBotCard call={entry.call} bot={resolveBot?.(entry.call.bot) ?? null} onOpenThread={onOpenThread} onLinkClick={onLinkClick} mentions={mentions} />
        : entry.kind === "memory" ? <NativeMemoryLine call={entry.call} />
        : entry.kind === "app" ? mcpApps && <McpAppEntry call={entry.call} host={mcpApps} />
        : entry.kind === "images" ? toolOutputs && <ToolImageEntry tool={entry.tool} paths={entry.paths} host={toolOutputs} onOpen={onOpenOutput} />
        : renderItem(entry.item, continued, { onLinkClick, connectors, mentions, pins, fork, turnUndo, onQuickReply: entry.item.kind === "message" && entry.item.id === lastMessageId ? onQuickReply : undefined })}
      {activity && <NativeTurnStatus activity={activity} />}
      {timing && <NativeTurnTime {...timing} />}
    </div>)}</div>;
});
