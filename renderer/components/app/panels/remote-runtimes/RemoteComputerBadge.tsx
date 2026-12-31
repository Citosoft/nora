import { Monitor } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** Names the computer something runs on, when that is not this one. */
export function RemoteComputerBadge({ name, offline = false }: { name: string; offline?: boolean }) {
  return <Badge variant="outline" title={offline ? `On ${name}, which is offline` : `On ${name}`} className="min-w-0 max-w-full gap-1 px-1.5 text-[10px] font-normal text-muted-foreground">
    <Monitor className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{name}</span>{offline && <span className="shrink-0">· Offline</span>}
  </Badge>;
}
