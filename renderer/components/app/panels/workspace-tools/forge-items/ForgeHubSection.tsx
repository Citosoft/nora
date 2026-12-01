import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { ForgeHubSectionProps } from "@/components/app/types/forge-items/hub.types";
import { ForgeHubItemRow } from "./ForgeHubItemRow";

/** A titled group of issues or requests in one hairline list, capped with a pointer to the sidebar for the rest. */
export function ForgeHubSection({ id, title, kind, provider, items, nowMs, tone, limit = 6, onOpen }: ForgeHubSectionProps) {
  if (!items.length) return null;

  const visible = items.slice(0, limit);
  const hiddenCount = items.length - visible.length;

  return (
    <section aria-labelledby={`forge-hub-${id}`}>
      <WorkspaceHomeHeading id={`forge-hub-${id}`} count={items.length} tone={tone === "attention" ? "attention" : undefined}>
        {title}
      </WorkspaceHomeHeading>
      <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
        {visible.map((item, index) => (
          <li key={item.id}>
            <ForgeHubItemRow kind={kind} provider={provider} item={item} nowMs={nowMs} order={index} tone={tone} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <p className="mt-2 px-1 text-[11px] text-muted-foreground">
          {hiddenCount} more in the sidebar
        </p>
      )}
    </section>
  );
}
