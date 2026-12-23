import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatUsageDay } from "@shared/org-server/usageInsights";
import { axisTicks } from "@/logic/usageReport";
import type { UsageDayChartProps } from "@/types/usage.types";

/** AI turns per day. Point anywhere in a day's column, or use the arrow keys, to read it; a table carries the same figures. */
export function UsageDayChart({ points, showMembers }: UsageDayChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(Math.max(...points.map((point) => point.runs)));
  const top = ticks.at(-1) ?? 1;
  const last = points.length - 1;
  const point = active === null ? undefined : points[active];

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    setActive(Math.max(0, Math.min(last, Math.floor(((event.clientX - box.left) / box.width) * points.length))));
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    const from = active ?? last;
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.max(0, Math.min(last, next)));
  };
  const describe = point ? `${formatUsageDay(point.day)}: ${point.runs} turns, ${point.failedRuns} failed${showMembers ? `, ${point.activeMembers} active members` : ""}` : "Use the arrow keys to read each day";

  return (
    <figure className="day-chart">
      <figcaption><h2>AI turns per day</h2></figcaption>
      <div className="plot">
        <div className="axis" aria-hidden="true">{[...ticks].reverse().map((tick) => <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }}>{tick.toLocaleString()}</span>)}</div>
        <div className="bars" role="slider" tabIndex={0} aria-label="AI turns per day" aria-valuemin={0} aria-valuemax={last} aria-valuenow={active ?? last} aria-valuetext={describe}
          onPointerMove={onPointerMove} onPointerLeave={() => setActive(null)} onKeyDown={onKeyDown} onFocus={() => setActive((current) => current ?? last)} onBlur={() => setActive(null)}>
          {ticks.map((tick) => <hr key={tick} style={{ bottom: `${(tick / top) * 100}%` }} />)}
          {points.map((entry, index) => <span key={entry.day} data-active={index === active || undefined}><b style={{ height: `${(entry.runs / top) * 100}%` }} /></span>)}
          {point && active !== null && (
            <div className="chart-tip" style={{ left: `${((active + 0.5) / points.length) * 100}%` }} data-side={active > last / 2 ? "left" : "right"}>
              <strong>{formatUsageDay(point.day)}</strong>
              <dl>
                <div><dt>AI turns</dt><dd>{point.runs.toLocaleString()}</dd></div>
                <div><dt>Failed</dt><dd>{point.failedRuns.toLocaleString()}</dd></div>
                {showMembers && <div><dt>Active members</dt><dd>{point.activeMembers.toLocaleString()}</dd></div>}
              </dl>
            </div>
          )}
        </div>
        <div className="days" aria-hidden="true">{[0, Math.floor(last / 2), last].map((index) => { const entry = points[index]; return entry && <span key={entry.day}>{formatUsageDay(entry.day)}</span>; })}</div>
      </div>
      <table className="visually-hidden">
        <caption>AI turns per day</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Turns</th><th scope="col">Failed</th></tr></thead>
        <tbody>{points.map((entry) => <tr key={entry.day}><th scope="row">{formatUsageDay(entry.day)}</th><td>{entry.runs}</td><td>{entry.failedRuns}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
