import { Smartphone } from "lucide-react";
import type { FlowBox } from "@/components/app/types/workflowFlow.types";

const WIDTH = 214;

/** The notification the example sends to your phone while it waits for approval. */
export function ApprovalToast({ box }: { box: FlowBox }) {
  return <div aria-hidden="true" style={{ left: box.x + box.width / 2 - WIDTH / 2, top: 0, width: WIDTH }}
    className="wf-toast absolute flex items-center gap-2 rounded-xl border bg-popover/95 py-1.5 pl-2.5 pr-1.5 shadow-xl backdrop-blur">
    <Smartphone className="size-3.5 shrink-0 text-muted-foreground" />
    <span className="min-w-0 flex-1 truncate text-[11px]"><span className="font-medium">Weekly report</span></span>
    <span className="wf-press rounded-md bg-primary px-2 py-1 text-[10px] font-semibold text-primary-foreground">Approve</span>
  </div>;
}
