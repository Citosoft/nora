import { useNoraConnectors } from "@/components/app/hooks/useNoraConnectors";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import { HomeWidget } from "./HomeWidget";
import type { HomeWidgetRef } from "@/components/app/types/work-home/widgets.types";

const NO_CONNECTORS: never[] = [];

/** App panels the user pinned to Home. Nothing shows until one is pinned from an open app. */
export function HomeWidgetsSection({ widgets, onOpenApp, onRemove }: { widgets: readonly HomeWidgetRef[]; onOpenApp(appId: string): void; onRemove(widget: HomeWidgetRef): void }) {
  const { connectors } = useNoraConnectors();
  if (!widgets.length) return null;
  return <section aria-labelledby="work-home-widgets" className="space-y-3">
    <WorkspaceHomeHeading id="work-home-widgets" count={widgets.length}>On your Home</WorkspaceHomeHeading>
    {widgets.map((widget) => <HomeWidget key={`${widget.appId}:${widget.panelId}`} widget={widget} connectors={connectors ?? NO_CONNECTORS} onOpenApp={onOpenApp} onRemove={() => onRemove(widget)} />)}
  </section>;
}
