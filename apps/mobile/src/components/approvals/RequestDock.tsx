import type { RequestDockProps } from "@/types/approval.types";
import { PromptDock } from "./PromptDock";
import { RequestCard } from "./RequestCard";

/** Whatever the agent is waiting on, pinned above the message field and asked one at a time. */
export function RequestDock({ request, count, folded, onToggle, ...card }: RequestDockProps) {
  return (
    <PromptDock>
      <RequestCard key={request.id} {...card} request={request} fold={{ folded, onToggle, docked: true }} position={count > 1 ? `1 of ${count}` : null} />
    </PromptDock>
  );
}
