import { useMemo } from "react";
import { useAppRuntime } from "@/components/app/hooks/useAppRuntime";
import { appWidgetUi } from "@shared/apps/widgetSpec";
import { Button } from "@/components/ui/button";
import { AppRenderer } from "@/components/app/panels/apps/AppRenderer";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { AppRuntime } from "@/components/app/types/apps.types";
import type { HomeWidgetRef } from "@/components/app/types/work-home/widgets.types";

interface HomeWidgetProps { widget: HomeWidgetRef; connectors: readonly Connector[]; onOpenApp(appId: string): void; onRemove(): void; }

/** One pinned app panel, live. It keeps the app's data and actions; when the app or panel is gone it says so and offers to remove it. */
export function HomeWidget({ widget, connectors, onOpenApp, onRemove }: HomeWidgetProps) {
  const runtime = useAppRuntime(widget.appId, connectors);
  const { app } = runtime;
  const ui = useMemo(() => app ? appWidgetUi(app.spec.ui, widget.panelId) : null, [app, widget.panelId]);
  const panelRuntime = useMemo<AppRuntime | null>(() => app && ui ? { ...runtime, app: { ...app, spec: { ...app.spec, ui } } } : null, [runtime, app, ui]);
  const gone = runtime.error ? runtime.error : app && !ui ? `This panel is no longer in ${app.name}.` : null;
  return <section aria-label={app ? `${app.name} widget` : "Home widget"} className="space-y-2">
    <div className="flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
      <span className="truncate">{app?.name ?? "App"}</span>
      <span className="flex shrink-0 items-center gap-1">
        {app && <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onOpenApp(widget.appId)}>Open app</Button>}
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={onRemove}>Remove</Button>
      </span>
    </div>
    {gone ? <p role="status" className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{gone}</p>
      : panelRuntime ? <AppRenderer runtime={panelRuntime} />
      : <p role="status" className="rounded-xl border px-4 py-6 text-center text-sm text-muted-foreground">Loading…</p>}
  </section>;
}
