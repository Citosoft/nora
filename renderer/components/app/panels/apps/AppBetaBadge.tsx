import type { AppBetaBadgeProps } from "@/components/app/types/apps.types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Shared BETA pill used across App Builder surfaces. */
export function AppBetaBadge({ className }: AppBetaBadgeProps) {
  return <Badge variant="default" className={cn("rounded-full px-1.5 py-0 text-[10px] font-semibold uppercase tracking-wider leading-4", className)}>BETA</Badge>;
}
