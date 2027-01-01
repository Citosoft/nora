import { useState } from "react";
import { CircleArrowUp } from "lucide-react";
import { useUpdatesElsewhere } from "@/components/app/hooks/useSoftwareUpdates";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { NoraUpdateIndicator, NoraUpdateState, ProviderUpdatesIndicator, UpdateIndicators as UpdateIndicatorsInput } from "@/components/app/types/updateIndicators.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const IndicatorDot = () => <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary ring-2 ring-background" aria-hidden="true" />;

function ProviderUpdatesButton({ notices, onUpdate, elsewhere, collapsed }: ProviderUpdatesIndicator & { elsewhere: number; collapsed: boolean }) {
  const [open, setOpen] = useState(false);
  const { onOpenUpdatesSettings } = useWorkspaceSidebarPorts();
  const total = notices.length + elsewhere;
  const label = total === 1 && notices.length === 1 ? `${notices[0].label} update available` : `${total} ${total === 1 ? "update" : "updates"} available`;
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="ghost" size="icon" aria-label={label} tooltip={label} className="relative size-8 text-muted-foreground">
        <CircleArrowUp className="size-4" aria-hidden="true" /><IndicatorDot />
      </Button>
    </PopoverTrigger>
    <PopoverContent side={collapsed ? "right" : "top"} align="start" className="w-72 p-1.5" aria-label="Updates">
      <p className="px-2 py-1.5 text-xs font-medium">Updates</p>
      <ul className="space-y-0.5">
        {notices.map((notice) => <li key={notice.toolId} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
          <AgentToolIcon toolId={notice.toolId} label="" className="size-6 bg-muted/80" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{notice.label}</p>
            <p className="truncate text-[10px] text-muted-foreground">{notice.installedVersion} → {notice.latestVersion}</p>
          </div>
          <Button variant="secondary" size="sm" className="h-7 px-2.5 text-xs" aria-label={`Update ${notice.label}`}
            onClick={() => { setOpen(false); onUpdate(notice.toolId); }}>Update</Button>
        </li>)}
      </ul>
      {elsewhere > 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">{elsewhere} {elsewhere === 1 ? "update" : "updates"} on your other devices</p>}
      <Button variant="ghost" size="sm" className="h-7 w-full justify-start px-2 text-xs" onClick={() => { setOpen(false); onOpenUpdatesSettings(); }}>Manage all updates</Button>
    </PopoverContent>
  </Popover>;
}

function noraUpdateLabel(state: NoraUpdateState): string {
  const name = state.latestVersion ? `Nora ${state.latestVersion}` : "A Nora update";
  switch (state.phase) {
    case "available": return `${name} is available — download to install on next restart`;
    case "downloading": return `${name} is downloading`;
    case "installing": return `${name} is installing`;
    case "ready": return `${name} is ready — restart to install`;
    case "manual": return `${name} is available — view release`;
  }
}

function NoraUpdateButton({ state, onInstall, onOpenRelease }: NoraUpdateIndicator) {
  const label = noraUpdateLabel(state);
  const busy = state.phase === "downloading" || state.phase === "installing";
  // While busy the button stays focusable so its tooltip still explains the in-progress state.
  const run = (): void => {
    if (state.phase === "ready" || state.phase === "available") onInstall();
    else if (state.phase === "manual") onOpenRelease();
  };
  return <Button variant="ghost" size="icon" aria-label={label} aria-disabled={busy} tooltip={label}
    className={`relative size-8 ${busy ? "cursor-default opacity-70" : ""}`} onClick={run}>
    <NoraGlyph className={`size-4 shrink-0 ${busy ? "motion-safe:animate-pulse" : ""}`} />
    {!busy && <IndicatorDot />}
  </Button>;
}

/** Footer indicators for available updates; renders nothing when everything is current. */
export function UpdateIndicators({ providers, nora, collapsed }: UpdateIndicatorsInput & { collapsed: boolean }) {
  const elsewhere = useUpdatesElsewhere();
  if (!providers && !nora && !elsewhere) return null;
  return <div role="group" aria-label="Available updates" className={collapsed ? "flex flex-col items-center gap-1" : "contents"}>
    {nora && <NoraUpdateButton {...nora} />}
    {(providers || elsewhere > 0) && <ProviderUpdatesButton notices={providers?.notices ?? []} onUpdate={providers?.onUpdate ?? (() => {})} elsewhere={elsewhere} collapsed={collapsed} />}
  </div>;
}
