export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { timeStyle: "short" });
}

/** The viewer's own calendar day, as YYYY-MM-DD. */
export function localDayKey(iso: string): string {
  const date = new Date(iso);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

/** "Today", "Yesterday" or the full date of the day an event fell on. */
export function formatDay(iso: string, now: number): string {
  const day = localDayKey(iso);
  const today = new Date(now);
  if (day === localDayKey(today.toISOString())) return "Today";
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day === localDayKey(yesterday.toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "full" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
