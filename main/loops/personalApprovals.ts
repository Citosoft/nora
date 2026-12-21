import type { LoopApprovalConfig, PersonalApproval } from "@shared/types/loop.types";
import type { LoopStageResult } from "@main/types/loopRunner.types";

export class ApprovalCancelled extends Error {}

export function expiryResult(config: LoopApprovalConfig | null | undefined, name: string): LoopStageResult {
  switch (config?.onTimeout) {
    case "approve": return { outcome: "approve", summary: "Approved automatically on expiry." };
    case "reject": return { outcome: "changes_requested", summary: "Rejected automatically on expiry." };
    case "cancel": throw new ApprovalCancelled(name + " expired. Workflow cancelled.");
    default: throw new Error(name + " approval expired without a response.");
  }
}

/** Only the current request can be answered, including after a restart or a rework pass. */
export function createPersonalApprovals() {
  const waiting = new Map<string, (approved: boolean) => void>();
  return {
    respond(id: string, approved: boolean) {
      const send = waiting.get(id);
      if (!send) throw new Error("This approval is no longer waiting for a decision.");
      send(approved);
    },
    wait(request: PersonalApproval, signal: AbortSignal): Promise<"approved" | "rejected" | "expired"> {
      return new Promise((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout>;
        const cleanup = () => {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          waiting.delete(request.id);
        };
        const abort = () => { cleanup(); reject(new Error("Approval interrupted.")); };
        const remaining = () => Date.parse(request.expiresAt) - Date.now();
        const check = () => {
          const ms = remaining();
          if (ms > 0) timer = setTimeout(check, Math.min(ms, 2_000_000_000));
          else { cleanup(); resolve("expired"); }
        };
        if (signal.aborted) return abort();
        signal.addEventListener("abort", abort, { once: true });
        waiting.set(request.id, approved => {
          cleanup();
          if (remaining() <= 0) { resolve("expired"); throw new Error("This approval expired."); }
          resolve(approved ? "approved" : "rejected");
        });
        check();
      });
    }
  };
}
