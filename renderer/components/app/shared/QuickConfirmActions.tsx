import { useRef, useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { QuickConfirmActionsProps } from "@/components/app/types/quickConfirm.types";

/** Compact one-click confirmation buttons shown beneath an idle assistant message that ends with a confirm question. */
export function QuickConfirmActions({ actions, onSelect }: QuickConfirmActionsProps) {
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  if (!actions.length) return null;

  return <div role="group" aria-label="Quick confirmation" className="mt-1.5 space-y-1">
    <div className="flex flex-wrap items-center gap-1.5">
      {actions.map((action) => {
        const primary = action.intent === "confirm";
        const busy = sending === action.id;
        const Icon = busy ? LoaderCircle : primary ? Check : X;
        return <Button key={action.id} type="button" size="sm" variant={primary ? "default" : "outline"}
          disabled={sending !== null}
          className={cn("h-7 gap-1.5 rounded-full px-3 text-xs font-medium", !primary && "text-muted-foreground hover:text-foreground")}
          onClick={async () => {
            if (inFlight.current) return;
            inFlight.current = true; setSending(action.id); setError(null);
            try { await onSelect(action.reply); }
            catch (cause) { setError(readIpcErrorMessage(cause, "Could not send reply.")); }
            finally { inFlight.current = false; setSending(null); }
          }}>
          <Icon className={cn("size-3.5 shrink-0", busy && "motion-safe:animate-spin")} aria-hidden="true" />
          <span>{action.label}</span>
        </Button>;
      })}
    </div>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </div>;
}
