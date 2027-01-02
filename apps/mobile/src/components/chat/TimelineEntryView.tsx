import { memo } from "react";
import type { BubbleColors } from "@/types/bot.types";
import type { TimelineEntry } from "@/types/conversationState.types";
import { ConnectorSignInItem } from "@/components/connectors/ConnectorSignInItem";
import { ChangesCard } from "./ChangesCard";
import { MilestoneItem, PlanItem, ReasoningItem } from "./CompactItems";
import { MessageItem } from "./MessageItem";
import { SubagentItem } from "./SubagentItem";
import { TimeDivider } from "./TimeDivider";
import { ToolHistory } from "./ToolHistory";

interface TimelineEntryViewProps {
  entry: TimelineEntry;
  closing: boolean;
  /** Set in a bot's own chat, which is drawn as bubbles on both sides. */
  bubble: BubbleColors | null;
}

export const TimelineEntryView = memo(function TimelineEntryView({ entry, closing, bubble }: TimelineEntryViewProps) {
  if (entry.kind === "time") return <TimeDivider at={entry.at} />;
  if (entry.kind === "tools") return <ToolHistory items={entry.items} />;
  if (entry.kind === "reasoning") return <ReasoningItem items={entry.items} />;
  if (entry.kind === "subagent") return <SubagentItem item={entry.item} children={entry.children} />;
  const item = entry.item;
  switch (item.kind) {
    case "message": return <MessageItem item={item} closing={closing} bubble={bubble} />;
    case "milestone": return <MilestoneItem item={item} />;
    case "plan": return <PlanItem item={item} />;
    case "changes":
    case "review": return <ChangesCard item={item} />;
    case "connector-sign-in": return <ConnectorSignInItem item={item} />;
  }
});
