import { Check } from "lucide-react";
import type { FlowBox, FlowNodeSpec, FlowNodeState } from "@/components/app/types/workflowFlow.types";

function StatusMark({ state }: { state: FlowNodeState }) {
  if (state === "done") return <span className="ml-auto grid size-4 place-items-center rounded-full bg-emerald-500/15 text-emerald-400"><Check className="size-2.5" strokeWidth={3} /></span>;
  if (state === "active") return <span className="relative ml-auto grid size-4 place-items-center"><span className="absolute size-2 rounded-full bg-primary motion-safe:animate-ping" /><span className="size-1.5 rounded-full bg-primary" /></span>;
  return <span className="ml-auto size-3 rounded-full border border-border" />;
}

/** One step of the example flow. It glows while it runs and shows a tick once it is done. */
export function FlowNode({ spec, box, state }: { spec: FlowNodeSpec; box: FlowBox; state: FlowNodeState }) {
  const Icon = spec.icon;
  return <div data-state={state} style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
    className="group/node absolute rounded-xl border bg-card/90 px-4 py-3.5 shadow-lg shadow-black/20 backdrop-blur-sm transition-[border-color,transform] duration-500 data-[state=active]:-translate-y-0.5 data-[state=active]:border-primary/60">
    <span aria-hidden="true" data-on={state === "active"} className="wf-ring pointer-events-none absolute -inset-px rounded-xl opacity-0 transition-opacity duration-500 data-[on=true]:opacity-100" />
    <div className="flex items-center gap-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground transition-colors duration-500 group-data-[state=active]/node:bg-primary/15 group-data-[state=active]/node:text-primary">
        <Icon className="size-4" aria-hidden="true" /></span>
      <span className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{spec.kicker}</span>
      <StatusMark state={state} />
    </div>
    <p className="mt-3 truncate text-[13px] font-medium leading-tight">{spec.title}</p>
    <p className="mt-1 truncate text-[11px] text-muted-foreground">{state === "active" ? spec.activeCaption : spec.caption}</p>
  </div>;
}
