import { useId, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { THIS_COMPUTER } from "@/components/app/constants/updateSettings";
import { useSoftwareUpdatesStore } from "@/components/app/hooks/useSoftwareUpdates";
import { summarizeUpdates } from "@/components/app/logic/software-updates/computers";
import { describeDevice, hasSoftware } from "@/components/app/logic/software-updates/status";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import type { ComputerUpdatesCardProps, DeviceStatus } from "@/components/app/types/softwareUpdates.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SettingsCard } from "../settingsUi";
import { NoraSoftwareRow } from "./NoraSoftwareRow";
import { ProviderSoftwareRow } from "./ProviderSoftwareRow";

const TONES: Record<DeviceStatus["tone"], string> = { normal: "text-muted-foreground", busy: "text-muted-foreground", update: "text-foreground", error: "text-destructive" };

/** Everything one computer runs, folded into a line until there is something to do. While it is away, what it last said is shown and cannot be changed. */
export function ComputerUpdatesCard({ updates }: ComputerUpdatesCardProps) {
  const store = useSoftwareUpdatesStore();
  const id = useId();
  const { computer, name, environment, away, notice, providers, nora } = updates;
  const status = describeDevice(updates);
  const expandable = hasSoftware(updates);
  const attention = status.tone !== "normal";
  const [open, setOpen] = useState(attention);
  const [noticed, setNoticed] = useState(attention);
  // Opens once by itself, and is then left as the user has it: finishing an update must not fold it away under the pointer.
  if (attention && !noticed) { setNoticed(true); setOpen(true); }
  const shown = expandable && open;
  const { ready } = summarizeUpdates([updates]);
  return <SettingsCard label={`Updates on ${name}`}>
    <div>
      <div className={cn("relative flex min-h-16 items-center gap-3 px-5 py-3 transition-colors", expandable && "hover:bg-muted/30")}>
        <span className="flex size-5 shrink-0 items-center justify-center"><ComputerIcon environment={environment} className={cn("size-4 text-muted-foreground", away && "opacity-50")} /></span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2">
            <h3 className={cn("min-w-0 truncate text-sm font-medium", away && "text-muted-foreground")}>
              {/* Stretched over the whole header, beneath its update button. */}
              {expandable ? <button type="button" aria-expanded={shown} aria-controls={`${id}-software`} aria-describedby={`${id}-status`} onClick={() => setOpen(!open)}
                className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{name}</button> : name}</h3>
            {computer === null && name !== THIS_COMPUTER && <Badge variant="secondary" className="shrink-0 px-1.5 py-0">{THIS_COMPUTER}</Badge>}
          </div>
          <p id={`${id}-status`} role="status" className={cn("flex items-center gap-1.5 text-xs tabular-nums", TONES[status.tone])}>
            {status.tone === "busy" && <Loader2 className="size-3 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {status.tone === "update" && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />}{status.text}</p>
        </div>
        {/* With a single update, its own row has the button once the card is open. */}
        {(ready > 1 || (ready === 1 && !shown)) && <Button variant="outline" size="sm" className="relative" aria-label={`Update everything on ${name}`} onClick={() => store.updateAll([updates])}>{ready > 1 ? `Update all ${ready}` : "Update"}</Button>}
        {expandable && <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200", shown && "rotate-180")} />}
      </div>
      {expandable && <div id={`${id}-software`} className={cn("grid motion-safe:transition-[grid-template-rows,visibility] motion-safe:duration-200 motion-safe:ease-out", shown ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-border/60">
            {notice && notice !== status.text && <p className="border-b border-border/40 px-5 py-2.5 text-xs text-muted-foreground">{notice}</p>}
            <ul className="divide-y divide-border/40">
              {(nora.version !== null || !away) && <NoraSoftwareRow updates={updates} />}
              {providers.map((provider) => <ProviderSoftwareRow key={provider.id} updates={updates} provider={provider} />)}
            </ul>
          </div>
        </div>
      </div>}
    </div>
  </SettingsCard>;
}
