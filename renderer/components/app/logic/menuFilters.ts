import type { MenuFilter, MenuFilterKey } from "@/components/app/types/menuFilter.types";

/** Left and right move between filters, skipping empty ones and wrapping round. Null leaves the key to the text, as when there is nothing to switch to. */
export function menuFilterForKey<Id extends string>(filters: readonly MenuFilter<Id>[], selected: Id, event: MenuFilterKey): Id | null {
  if ((event.key !== "ArrowLeft" && event.key !== "ArrowRight") || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return null;
  const reachable = filters.filter((filter) => filter.count > 0 || filter.id === selected);
  if (reachable.length < 2) return null;
  const step = event.key === "ArrowRight" ? 1 : reachable.length - 1;
  return reachable[(reachable.findIndex((filter) => filter.id === selected) + step) % reachable.length].id;
}
