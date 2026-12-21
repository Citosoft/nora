import type { UsageRankedRow } from "@/components/app/types/organizations.types";

/** A titled breakdown: one row per entry with a thin bar showing its size against the largest entry. */
export function UsageRankedList({ title, rows, emptyText }: { title: string; rows: readonly UsageRankedRow[]; emptyText: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section aria-label={title} className="rounded-xl border border-border/70 bg-card px-4 py-3">
      <h4 className="mb-2 text-sm font-medium text-foreground">{title}</h4>
      {rows.length === 0 ? <p className="py-2 text-sm text-muted-foreground">{emptyText}</p> : (
        <table className="w-full table-fixed text-sm">
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="align-middle">
                <th scope="row" className="w-[45%] truncate py-1.5 pr-3 text-left font-normal text-foreground">{row.label}</th>
                <td className="py-1.5 pr-3" aria-hidden="true">
                  <div className="h-1.5 rounded-full bg-muted">
                    <div className="h-1.5 rounded-full bg-primary/80" style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }} />
                  </div>
                </td>
                <td className="w-24 py-1.5 text-right tabular-nums text-muted-foreground">
                  {row.valueLabel}{row.detail ? <span className="block text-[11px]">{row.detail}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
