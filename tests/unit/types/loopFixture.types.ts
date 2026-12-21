import type { LoopDefinition, LoopRoleOutcome } from "@shared/appTypes";
import type { LoopRunnerDeps, LoopThreadRuntime, LoopThreadResult } from "@main/types/loopRunner.types";
export interface LoopFixtureOptions {
  connectors?: LoopRunnerDeps["connectors"];
  personalApprovals?: LoopRunnerDeps["personalApprovals"];
  definition?: LoopDefinition;
  resolveBot?: LoopRunnerDeps["resolveBot"];
  execute?: (input: Parameters<LoopThreadRuntime["execute"]>[0]) => Promise<LoopFixtureResult>;
  prepare?: LoopThreadRuntime["prepare"];
  prepareWorktree?: LoopRunnerDeps["prepareWorktree"];
  orgApprovals?: LoopRunnerDeps["orgApprovals"];
  nowIso?: LoopRunnerDeps["nowIso"];
}

export interface LoopFixtureResult extends LoopThreadResult {
  report?: { output?: import("@shared/types/loop.types").WorkflowJson; attemptId: string; outcome: LoopRoleOutcome; summary: string };
}
