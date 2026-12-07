import { useMemo } from "react";
import type { ComponentFn } from "@json-render/react";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import type { AppCatalog } from "@shared/apps/catalog";
import { appValueFormatSchema } from "@shared/apps/catalog";
import type { AppValueFormat } from "@shared/types/apps/apps.types";
import { appRows, formatAppValue } from "@/components/app/logic/apps/formatValue";
import { buildHeatmapGrid } from "@/components/app/logic/apps/heatmap";
import { propChoice, propNumber, propText } from "@/components/app/logic/apps/propText";
import { cn } from "@/lib/utils";

const FORMATS = appValueFormatSchema.options;
const asFormat = (value: unknown): AppValueFormat | undefined => FORMATS.includes(value as AppValueFormat) ? value as AppValueFormat : undefined;

const BAR_TONES = {
  default: "bg-primary",
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-destructive"
} as const;

const SPARK_STROKE = {
  default: "hsl(var(--primary))",
  success: "hsl(160 55% 42%)",
  warning: "hsl(32 92% 48%)",
  danger: "hsl(var(--destructive))"
} as const;

const SEGMENT_COLOURS = [
  "bg-primary",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-sky-500",
  "bg-rose-500"
] as const;

const HEATMAP_LEVELS = [
  "bg-muted/60",
  "bg-primary/25",
  "bg-primary/50",
  "bg-primary/75",
  "bg-primary"
] as const;

export const AppProgress: ComponentFn<AppCatalog, "Progress"> = ({ props }) => {
  const value = propNumber(props.value, 0);
  const max = Math.max(0.0001, propNumber(props.max, 100));
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  const tone = propChoice(props.tone, ["default", "success", "warning", "danger"] as const, "default");
  const label = propText(props.label);
  const showValue = props.showValue !== false;
  return <div className="flex flex-col gap-1.5">
    {(label || showValue) && <div className="flex items-center justify-between gap-2 text-xs">
      <span className="truncate font-medium text-foreground">{label}</span>
      {showValue && <span className="shrink-0 tabular-nums text-muted-foreground">{pct}%</span>}
    </div>}
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label || "Progress"}
      className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full transition-all", BAR_TONES[tone])} style={{ width: `${pct}%` }} />
    </div>
  </div>;
};

export const AppSparkline: ComponentFn<AppCatalog, "Sparkline"> = ({ props }) => {
  const rows = appRows(props.rows);
  const valueKey = propText(props.valueKey);
  const label = propText(props.label);
  const tone = propChoice(props.tone, ["default", "success", "warning", "danger"] as const, "default");
  const height = propNumber(props.height, 48);
  const stroke = SPARK_STROKE[tone];
  const data = useMemo(() => rows.map((row, index) => ({
    index,
    value: typeof row[valueKey] === "number" ? row[valueKey] : Number(row[valueKey]) || 0
  })), [rows, valueKey]);

  if (!data.length) return <p className="text-xs text-muted-foreground">No data</p>;
  return <div className="flex flex-col gap-1">
    {label && <span className="text-xs text-muted-foreground">{label}</span>}
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Tooltip formatter={(value: unknown) => typeof value === "number" ? value.toLocaleString() : String(value ?? "")} labelFormatter={() => ""} />
          <Area type="monotone" dataKey="value" stroke={stroke} fill={stroke} fillOpacity={0.18} strokeWidth={2} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  </div>;
};

export const AppStatBar: ComponentFn<AppCatalog, "StatBar"> = ({ props }) => {
  const rows = appRows(props.rows);
  const labelKey = propText(props.labelKey);
  const valueKey = propText(props.valueKey);
  const format = asFormat(props.format) ?? "number";
  const currency = propText(props.currency) || undefined;

  const segments = useMemo(() => {
    const items = rows.map((row) => ({
      label: formatAppValue(row[labelKey]) || "Other",
      value: Math.max(0, typeof row[valueKey] === "number" ? row[valueKey] : Number(row[valueKey]) || 0)
    })).filter((entry) => entry.value > 0);
    const total = items.reduce((sum, entry) => sum + entry.value, 0);
    return { items, total };
  }, [rows, labelKey, valueKey]);

  if (!segments.items.length || segments.total <= 0) return <p className="text-xs text-muted-foreground">Nothing to show.</p>;

  return <div className="flex flex-col gap-2.5">
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
      {segments.items.map((segment, index) => (
        <div key={`${segment.label}-${index}`}
          title={`${segment.label}: ${formatAppValue(segment.value, format, currency)} (${Math.round((segment.value / segments.total) * 100)}%)`}
          className={cn("h-full transition-all", SEGMENT_COLOURS[index % SEGMENT_COLOURS.length])}
          style={{ width: `${(segment.value / segments.total) * 100}%` }} />
      ))}
    </div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {segments.items.map((segment, index) => (
        <div key={`${segment.label}-${index}`} className="flex items-center gap-1.5">
          <span className={cn("size-2 shrink-0 rounded-full", SEGMENT_COLOURS[index % SEGMENT_COLOURS.length])} aria-hidden="true" />
          <span className="text-muted-foreground">{segment.label}</span>
          <span className="font-medium tabular-nums text-foreground">{formatAppValue(segment.value, format, currency)}</span>
        </div>
      ))}
    </div>
  </div>;
};

export const AppHeatmap: ComponentFn<AppCatalog, "Heatmap"> = ({ props }) => {
  const rows = appRows(props.rows);
  const dateKey = propText(props.dateKey);
  const valueKey = propText(props.valueKey) || undefined;
  const weeks = propNumber(props.weeks, 16);
  const grid = useMemo(() => buildHeatmapGrid(rows, dateKey, valueKey, weeks), [rows, dateKey, valueKey, weeks]);

  return <div className="thin-scrollbar overflow-x-auto pb-1">
    <div className="inline-flex gap-1" role="img" aria-label={`Activity heatmap over ${weeks} weeks`}>
      {grid.weeks.map((week, weekIndex) => (
        <div key={weekIndex} className="flex flex-col gap-1">
          {week.map((day) => (
            <div key={day.key} title={`${day.label}: ${day.count.toLocaleString()}`}
              className={cn("size-3 rounded-[2px] transition-colors", HEATMAP_LEVELS[day.level])} />
          ))}
        </div>
      ))}
    </div>
  </div>;
};
