/** Moves `id` to the front of the most-recently-active list and trims it to `limit`. */
export function touchRecentId(recent: readonly string[], id: string, limit: number): readonly string[] {
  return [id, ...recent.filter((entry) => entry !== id)].slice(0, limit);
}
