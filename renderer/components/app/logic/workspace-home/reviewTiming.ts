import type { ReviewPause, TriageLimits } from "@shared/types/focus/home.types";

export function reviewIntervalLabel(minutes: number): string {
  if (minutes % 60) return `${minutes} minutes`;
  return minutes === 60 ? "1 hour" : `${minutes / 60} hours`;
}

export function reviewPauseMessage(pause: ReviewPause, limits: TriageLimits): string {
  const reason = pause.reason === "daily"
    ? `Nora has reached your Home triage limit of ${limits.dailyReviews} ${limits.dailyReviews === 1 ? "review" : "reviews"} per 24 hours.`
    : `Nora waits ${reviewIntervalLabel(limits.intervalMinutes)} between Home reviews.`;
  // Round up so the displayed minute is never earlier than the actual eligibility time.
  const next = new Date(Math.ceil(pause.nextReviewAt / 60_000) * 60_000);
  const when = next.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  return `${reason} Next review available ${when}. Adjust in Settings → AI → Home triage.`;
}
