import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BotModelTiersFieldsProps } from "@/components/app/types/botEditor.types";
import { ProviderModelFields } from "../ProviderModelFields";

/** Optional fallback and routine models; collapsed by default so the General tab stays compact. */
export function BotModelTiersFields({ workspace, fallbackModel, routineModel, disabled, onChange }: BotModelTiersFieldsProps) {
  const [open, setOpen] = useState(false);
  const configuredCount = (fallbackModel ? 1 : 0) + (routineModel ? 1 : 0);
  const summary = configuredCount === 0 ? "Optional" : configuredCount === 1 ? "1 configured" : "2 configured";

  return <div className="rounded-md border border-border/70 bg-muted/20">
    <button
      type="button"
      aria-expanded={open}
      onClick={() => setOpen((current) => !current)}
      className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span>Fallback &amp; routine models</span>
      <span className="flex items-center gap-1.5 font-normal text-muted-foreground">
        <span>{summary}</span>
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </span>
    </button>
    {open && <div className="space-y-3 border-t border-border/70 px-3 py-3">
      <div className="space-y-1 text-sm">
        <span className="text-xs font-medium">Fallback model</span>
        <ProviderModelFields workspace={workspace} value={fallbackModel} disabled={disabled} layout="inline" onChange={(model) => onChange({ fallbackModel: model })}
          labels={{ provider: "Fallback provider", model: "Fallback model", clear: "None" }} />
        <p className="text-xs text-muted-foreground">Used automatically when the primary provider or model is unavailable.</p>
      </div>
      <div className="space-y-1 text-sm">
        <span className="text-xs font-medium">Routine &amp; heartbeat model</span>
        <ProviderModelFields workspace={workspace} value={routineModel} disabled={disabled} layout="inline" onChange={(model) => onChange({ routineModel: model })}
          labels={{ provider: "Routine provider", model: "Routine model", clear: "None" }} />
        <p className="text-xs text-muted-foreground">A lighter model for scheduled routines and heartbeats. None runs them on the primary model.</p>
      </div>
    </div>}
  </div>;
}
