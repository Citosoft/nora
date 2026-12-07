import type { AppValueFormat } from "@shared/types/apps/apps.types";
import type { JsonValue } from "@main/jsonValue";
import type { AppRow } from "./apps.types";
/** A cell the user can edit in place; `onCommit` receives the typed text, which the Table turns into the row's field value. */
export interface AppEditableCellProps { text: string; numeric: boolean; onCommit(value: string): void; }
/** The ranges a DateRange input offers; "custom" shows two date fields instead. */
export type AppDateRangePreset = "today" | "last7" | "last30" | "thisMonth" | "lastMonth" | "custom";
/** One cell of a month grid. */
export interface CalendarDay { key: string; day: number; inMonth: boolean; today: boolean; rows: AppRow[]; }
export interface CalendarMonth { label: string; weeks: CalendarDay[][]; }
/** Rows on screen out of a longer list, and how many wait behind Show more. */
export interface ShownRows { rows: readonly AppRow[]; hidden: number; showMore(): void; }
/** Shared props for rendering a formatted value (link, email, badge, boolean, code, or plain text). */
export interface AppFormattedValueProps { value: JsonValue | undefined; format?: AppValueFormat; currency?: string; fallback?: string; }
/** One day cell in a Heatmap grid. */
export interface HeatmapCell { key: string; label: string; count: number; level: 0 | 1 | 2 | 3 | 4; }
/** Columns (weeks) of 7 daily cells for a Heatmap. */
export interface HeatmapGrid { weeks: HeatmapCell[][]; max: number; }
/** Option item used by RadioGroup, SegmentedControl, and MultiSelect. */
export interface AppOptionItem { value: string; label: string; description?: string; }
