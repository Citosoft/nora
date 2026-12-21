import { bindingModelName } from "@shared/providers/modelName";
import { ArrowRight } from "lucide-react";
import { diffProviderTransition, formatProviderTransitionText } from "@shared/conversations/providerTransitionSummary";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { NativeMilestoneProps } from "@/components/app/types/nativePanels.types";

/** Renders a timeline milestone divider, with structured provider/model badges on handoffs. */
export function NativeMilestone({ item }: NativeMilestoneProps) {
  const transition = item.transition;
  if (!transition) {
    return (
      <div className="flex items-center gap-3 py-1" role="status">
        <div className="h-px flex-1 bg-border/60" aria-hidden="true" />
        <p className="text-xs text-muted-foreground">{item.text}</p>
        <div className="h-px flex-1 bg-border/60" aria-hidden="true" />
      </div>
    );
  }
  const { from, to } = transition;
  const summary = formatProviderTransitionText(from, to);
  const diff = diffProviderTransition(from, to);
  const showEndpointPair = diff.providerChanged || diff.modelChanged;
  return (
    <div className="flex items-center gap-3 py-1" role="status" title={summary}>
      <div className="h-px flex-1 bg-border/60" aria-hidden="true" />
      <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-3 py-1 text-xs text-muted-foreground">
        {showEndpointPair ? (
          <>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <AgentToolIcon connection={from.connection} toolId={from.kind} label="" className="size-3.5 shrink-0" />
              <span className="max-w-40 truncate">{bindingModelName(from)}</span>
            </span>
            <ArrowRight className="size-3 shrink-0 opacity-60" aria-hidden="true" />
            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground">
              <AgentToolIcon connection={to.connection} toolId={to.kind} label="" className="size-3.5 shrink-0" />
              <span className="max-w-44 truncate">{bindingModelName(to)}</span>
            </span>
          </>
        ) : (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <AgentToolIcon connection={to.connection} toolId={to.kind} label="" className="size-3.5 shrink-0" />
            <span className="truncate">{summary}</span>
          </span>
        )}
        {showEndpointPair && <span className="text-[11px] text-muted-foreground/80">· Context carried over</span>}
      </div>
      <div className="h-px flex-1 bg-border/60" aria-hidden="true" />
    </div>
  );
}
