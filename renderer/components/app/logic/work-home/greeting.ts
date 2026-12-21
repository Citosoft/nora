/** A time-of-day greeting; the name is the first word of the stored display name, and absent when none is known. */
export function buildGreeting(now: Date, displayName: string): string {
  const hour = now.getHours();
  const phase = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening";
  const first = displayName.trim().split(/\s+/)[0];
  return first ? `${phase}, ${first}.` : `${phase}.`;
}
