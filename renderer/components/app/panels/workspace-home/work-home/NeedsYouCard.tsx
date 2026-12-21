import { Button } from "@/components/ui/button";
import { ThreadAge } from "@/components/app/panels/threads/ThreadAge";
import type { NeedsYouCard as NeedsYouCardModel, WorkHomeOpen } from "@/components/app/types/work-home/workHome.types";

const OPEN_LABELS: Readonly<Record<NeedsYouCardModel["source"], string>> = { workflow: "Review", connector: "Sign in", alert: "Look", thread: "Open" };

/** One thing waiting on the user: what it is, how long it has waited, and the button that takes them to it. */
export function NeedsYouCard({ card, now, onOpen }: { card: NeedsYouCardModel; now: number; onOpen(entry: WorkHomeOpen): void }) {
  return <li className="flex items-center justify-between gap-3 px-4 py-3">
    <div className="min-w-0">
      <p className="truncate text-sm font-medium">{card.title}</p>
      <p className="truncate text-xs text-muted-foreground">{card.detail && <>{card.detail} · </>}<ThreadAge updatedAt={card.waitingSince} now={now} /></p>
    </div>
    <Button size="sm" variant="outline" onClick={() => onOpen(card.open)}>{OPEN_LABELS[card.source]}</Button>
  </li>;
}
