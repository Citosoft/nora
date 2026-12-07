import type { AppRow } from "@/components/app/types/apps.types";
import type { HeatmapCell, HeatmapGrid } from "@/components/app/types/appsComponents.types";

const DAY_MS = 86_400_000;

function toDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseRowDate(value: unknown): Date | null {
  if (typeof value === "number") return new Date(value > 1e12 ? value : value * 1000);
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Builds a GitHub-style weekly activity grid ending on `now`, summing `valueKey` or counting rows per calendar day. */
export function buildHeatmapGrid(rows: readonly AppRow[], dateKey: string, valueKey: string | undefined, weekCount: number, now = new Date()): HeatmapGrid {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const parsed = parseRowDate(row[dateKey]);
    if (!parsed) continue;
    const key = toDayKey(parsed);
    const amount = valueKey ? (typeof row[valueKey] === "number" ? row[valueKey] : Number(row[valueKey]) || 0) : 1;
    counts.set(key, (counts.get(key) ?? 0) + Math.max(0, amount));
  }

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const totalDays = weekCount * 7;
  // Align end of grid to Saturday of the current week so columns are Sunday..Saturday.
  const endAligned = new Date(end.getTime() + (6 - end.getDay()) * DAY_MS);
  const start = new Date(endAligned.getTime() - (totalDays - 1) * DAY_MS);

  const raw: { key: string; label: string; count: number }[] = [];
  let max = 0;
  for (let i = 0; i < totalDays; i++) {
    const day = new Date(start.getTime() + i * DAY_MS);
    const key = toDayKey(day);
    const count = day.getTime() > end.getTime() ? 0 : (counts.get(key) ?? 0);
    if (count > max) max = count;
    raw.push({ key, label: day.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }), count });
  }

  const toLevel = (count: number): 0 | 1 | 2 | 3 | 4 => {
    if (count <= 0 || max <= 0) return 0;
    const ratio = count / max;
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.5) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
  };

  const weeks: HeatmapCell[][] = [];
  for (let w = 0; w < weekCount; w++) {
    weeks.push(raw.slice(w * 7, w * 7 + 7).map((entry) => ({ ...entry, level: toLevel(entry.count) })));
  }
  return { weeks, max };
}
