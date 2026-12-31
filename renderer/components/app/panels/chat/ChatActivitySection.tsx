import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { activityClearScope } from "@/components/app/logic/chatActivityVisibility";
import type { ChatActivityClearScope, ChatActivitySectionProps } from "@/components/app/types/chatActivity.types";
import { ChatActivityClearDialog } from "./ChatActivityClearDialog";
import { ChatActivityTimeline } from "./ChatActivityTimeline";
import { ChatWorkSection } from "./ChatWorkSection";

/** The chat's activity log, with older entries tucked away and a confirmed way to clear it. */
export function ChatActivitySection({ activity, now, onOpenThread }: ChatActivitySectionProps) {
  // Fixed when the dialog opens, so entries arriving while the user reads it are not cleared unseen.
  const [confirming, setConfirming] = useState<ChatActivityClearScope | null>(null);
  const { onClear } = activity;
  const scope = onClear ? activityClearScope(activity.events) : null;
  return <ChatWorkSection title="Activity" count={activity.events.length}>
    <ChatActivityTimeline events={activity.events} hideAfterDays={activity.hideAfterDays} now={now} onOpenThread={onOpenThread} />
    {scope && <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(scope)}
      className="ml-5 mt-1 h-7 gap-1.5 px-2 text-xs font-normal text-muted-foreground">
      <Trash2 aria-hidden="true" className="size-3" />Clear activity…</Button>}
    {onClear && <ChatActivityClearDialog scope={confirming} onCancel={() => setConfirming(null)}
      onConfirm={async (through) => { await onClear(through); setConfirming(null); }} />}
  </ChatWorkSection>;
}
