import type { InboxItem, InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { InboxArrivalWatch } from "@main/types/inbox/inbox.types";

/** Reports which of the items given each time were not in the set given before; those present at the start are never new. */
export function trackArrivals(initial: readonly InboxItem[]): (selected: readonly InboxItem[]) => InboxItem[] {
  let seen = new Set(initial.map((item) => item.id));
  return (selected) => {
    const arrived = selected.filter((item) => !seen.has(item.id));
    seen = new Set(selected.map((item) => item.id));
    return arrived;
  };
}

/**
 * Calls `onChange` with every inbox snapshot and the items that newly entered `select`'s set since the last one (an item
 * that leaves and returns, such as one waking from a snooze, arrives again). Items already selected when watching
 * starts are treated as seen, so they are never announced.
 */
export function watchInboxArrivals(watch: InboxArrivalWatch, onChange: (snapshot: InboxSnapshot, arrived: InboxItem[]) => void): () => void {
  const track = trackArrivals(watch.select(watch.inbox.snapshot()));
  return watch.inbox.subscribe((snapshot) => onChange(snapshot, track(watch.select(snapshot))));
}
