import type { LoopRunner } from "./loopRunner.types";
import type { LoopTriggerService } from "./loopTriggers.types";

export interface RegisterLoopIpcDeps {
  loopRunner: LoopRunner;
  /** Starts after the native runtime is up, so it is read at call time. */
  loopTriggers: () => LoopTriggerService | null;
}
