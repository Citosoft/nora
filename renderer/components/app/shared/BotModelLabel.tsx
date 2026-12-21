import { Cpu } from "lucide-react";
import type { BotModelLabelProps } from "@/components/app/types/botNavigation.types";

export function BotModelLabel({ model, source = "Chat model" }: BotModelLabelProps) {
  const value = model || "Automatic";
  return <span title={`${source} · ${value}`} className="inline-flex min-w-0 max-w-full items-center gap-1 align-middle text-xs font-normal text-muted-foreground">
    <Cpu aria-hidden className="size-3 shrink-0" />
    <span className="sr-only">{source} </span>
    <span className="truncate">{value}</span>
  </span>;
}
