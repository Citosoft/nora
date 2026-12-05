import type { BotModelTiersFieldsProps } from "@/components/app/types/botEditor.types";
import { ProviderModelFields } from "../ProviderModelFields";

/** Optional fallback and routine models; choosing "None" as the provider clears the tier so the primary model is used. */
export function BotModelTiersFields({ workspace, fallbackModel, routineModel, disabled, onChange }: BotModelTiersFieldsProps) {
  return <div className="space-y-4">
    <div className="space-y-1.5 text-sm"><span className="font-medium">Fallback model</span>
      <ProviderModelFields workspace={workspace} value={fallbackModel} disabled={disabled} onChange={(model) => onChange({ fallbackModel: model })}
        labels={{ provider: "Fallback provider", model: "Fallback model", clear: "None" }} />
      <p className="text-xs text-muted-foreground">Used automatically when the primary provider or model is unavailable.</p></div>
    <div className="space-y-1.5 text-sm"><span className="font-medium">Routine & heartbeat model</span>
      <ProviderModelFields workspace={workspace} value={routineModel} disabled={disabled} onChange={(model) => onChange({ routineModel: model })}
        labels={{ provider: "Routine provider", model: "Routine model", clear: "None" }} />
      <p className="text-xs text-muted-foreground">A lighter model for scheduled routines and heartbeats. None runs them on the primary model.</p></div>
  </div>;
}
