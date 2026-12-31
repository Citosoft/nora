import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ServerSetupProgressProps } from "@/components/app/types/serverSetup.types";

export function ServerSetupProgress({ step, onCancel }: ServerSetupProgressProps) {
  return <div className="flex items-center gap-2">
    <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
    <p role="status" className="min-w-0 flex-1 text-xs text-muted-foreground">{step}…</p>
    <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
  </div>;
}
