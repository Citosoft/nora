import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { WorkspaceHubShortcutsProps } from "@/components/app/types/workspace-hub/hub.types";

/** Right-rail navigation list: monochrome icons, label and an optional count, no chrome until hover. */
export function WorkspaceHubShortcuts({ id, title, items }: WorkspaceHubShortcutsProps) {
  if (!items.length) return null;

  return (
    <section aria-labelledby={`hub-shortcuts-${id}`}>
      <WorkspaceHomeHeading id={`hub-shortcuts-${id}`}>{title}</WorkspaceHomeHeading>
      <ul className="-mx-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={item.onSelect}
              title={item.hint}
              className="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-4 shrink-0 place-items-center text-muted-foreground transition-colors group-hover:text-foreground">
                {item.icon}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-foreground/90">{item.label}</span>
              {item.count !== undefined && (
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{item.count}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
