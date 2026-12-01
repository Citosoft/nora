import { CircleCheck, CircleDashed, CircleMinus, CircleSlash, CircleX, LoaderCircle, type LucideIcon } from "lucide-react";
import type { ForgeWorkflowStatusTone, WorkflowRunStatusGlyphProps } from "@/components/app/types/forge-items/workflowRun.types";
import { cn } from "@/lib/utils";

const GLYPHS: Readonly<Record<ForgeWorkflowStatusTone, { icon: LucideIcon; className: string }>> = {
  success: { icon: CircleCheck, className: "text-emerald-600 dark:text-emerald-400" },
  failure: { icon: CircleX, className: "text-rose-600 dark:text-rose-400" },
  cancelled: { icon: CircleSlash, className: "text-muted-foreground" },
  skipped: { icon: CircleMinus, className: "text-muted-foreground/70" },
  running: { icon: LoaderCircle, className: "text-amber-600 motion-safe:animate-spin dark:text-amber-400" },
  queued: { icon: CircleDashed, className: "text-amber-600/80 dark:text-amber-400/80" },
  neutral: { icon: CircleDashed, className: "text-muted-foreground/70" }
};

/** The one status glyph used for runs, jobs and steps, so every level reads the same way. */
export function WorkflowRunStatusGlyph({ tone, className }: WorkflowRunStatusGlyphProps) {
  const { icon: Icon, className: toneClass } = GLYPHS[tone];
  return <Icon className={cn("size-4 shrink-0", toneClass, className)} aria-hidden="true" />;
}
