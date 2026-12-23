import { useState } from "react";
import { formatUsageCount } from "@shared/org-server/usageInsights";
import type { UsageBreakdownProps } from "@/types/usage.types";

const SHORT_LENGTH = 5;

/** A ranked list with a bar behind each amount, all on one scale. */
export function UsageBreakdown({ title, unit, rows, emptyText }: UsageBreakdownProps) {
  const [expanded, setExpanded] = useState(false);
  const max = Math.max(1, ...rows.map((row) => row.value));
  const visible = expanded ? rows : rows.slice(0, SHORT_LENGTH);
  return (
    <section className="breakdown">
      <header><h2>{title}</h2><span>{unit}</span></header>
      {rows.length === 0 ? <p>{emptyText}</p> : (
        <ul>
          {visible.map((row) => (
            <li key={row.key}>
              <span className="breakdown-label">{row.label}</span>
              {row.detail && <small>{row.detail}</small>}
              <span className="breakdown-value">{formatUsageCount(row.value)}</span>
              <i aria-hidden="true"><b style={{ width: `${(row.value / max) * 100}%` }} /></i>
            </li>
          ))}
        </ul>
      )}
      {rows.length > SHORT_LENGTH && <button type="button" className="text-button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : `Show all ${rows.length}`}</button>}
    </section>
  );
}
