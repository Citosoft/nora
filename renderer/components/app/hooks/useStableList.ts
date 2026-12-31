import { useRef } from "react";

/** The same array for as long as its items are the same, so effects restart only when an item joins, leaves or moves. */
export function useStableList<Item>(items: readonly Item[]): readonly Item[] {
  const latest = useRef(items);
  if (items.length !== latest.current.length || items.some((item, index) => item !== latest.current[index])) latest.current = items;
  return latest.current;
}
