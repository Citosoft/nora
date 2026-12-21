import { HomeBotAvatar } from "@/components/app/shared/HomeBotAvatar";
import { ThreadAge } from "@/components/app/panels/threads/ThreadAge";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { WorkHomeOpen, WorkingNowRow } from "@/components/app/types/work-home/workHome.types";

/** Work in flight: running threads and workflow runs, each opening where it can be followed. */
export function WorkingNowSection({ rows, now, onOpen }: { rows: readonly WorkingNowRow[]; now: number; onOpen(entry: WorkHomeOpen): void }) {
  if (!rows.length) return null;
  return <section aria-labelledby="work-home-working">
    <WorkspaceHomeHeading id="work-home-working" count={rows.length}>Nora is working</WorkspaceHomeHeading>
    <ul className="divide-y overflow-hidden rounded-xl border bg-card/40">
      {rows.map((row) => <li key={row.id}>
        <button type="button" onClick={() => onOpen(row.open)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
          <HomeBotAvatar bot={row.owner.kind === "bot" ? row.owner.bot : { name: "Nora", avatar: null }} />
          <span className="min-w-0 flex-1 truncate text-sm">{row.title}</span>
          <ThreadAge updatedAt={row.startedAt} now={now} className="text-xs" />
        </button>
      </li>)}
    </ul>
  </section>;
}
