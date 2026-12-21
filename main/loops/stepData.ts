import { compileSelect, toolResultInput } from "@main/apps/selectRows";
import type { LoopIteration, LoopRun, LoopRunRole } from "@shared/appTypes";
import type { WorkflowData, WorkflowJson } from "@shared/types/loop.types";
import type { LoopRunnerDeps, LoopStageResult } from "@main/types/loopRunner.types";
import { boundedValue } from "@shared/loops/steps";

export function runData(run: LoopRun, iteration: LoopIteration): WorkflowData {
  return {
    trigger: run.triggerInput ?? { kind: "manual", objective: run.objective },
    steps: Object.fromEntries(iteration.results.map(result => [result.roleId, {
      output: result.output === undefined ? result.summary : result.output
    }]))
  };
}

/** A whole-field reference preserves the JSON type. Embedded values become text. */
export function renderTemplate(template: string, data: WorkflowData): WorkflowJson {
  const resolve = (path: string): WorkflowJson => {
    let current: WorkflowJson = data;
    for (const key of path.trim().split(".")) {
      if (!current || typeof current !== "object" || !Object.hasOwn(current, key)) throw new Error("Missing workflow value: " + path);
      current = Array.isArray(current) ? current[Number(key)] : current[key];
      if (current === undefined) throw new Error("Missing workflow value: " + path);
    }
    return current;
  };
  const whole = /^\{\{([^{}]+)\}\}$/.exec(template);
  if (whole) return resolve(whole[1]);
  return template.replace(/\{\{([^{}]+)\}\}/g, (_, path: string) => {
    const value = resolve(path);
    return typeof value === "string" ? value : JSON.stringify(value);
  });
}

function interpolate(value: WorkflowJson, data: WorkflowData): WorkflowJson {
  if (typeof value === "string") return renderTemplate(value, data);
  if (Array.isArray(value)) return value.map(item => interpolate(item, data));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, interpolate(item, data)]));
  return value;
}

export async function evaluateStep(stage: LoopRunRole, data: WorkflowData, run: LoopRun,
  deps: LoopRunnerDeps, beforeCall: () => Promise<void>): Promise<LoopStageResult> {
  if (stage.kind === "condition") {
    const output = await compileSelect(stage.expression).evaluate(data);
    if (typeof output !== "boolean") throw new Error(stage.name + " must return true or false.");
    const nextStageId = output ? stage.whenTrue : stage.whenFalse;
    return { outcome: "complete", output, nextStageId, summary: String(output) + " → " + (nextStageId ?? "End") };
  }
  if (stage.kind !== "connector-action" || !deps.connectors) throw new Error("Workflow connector access is unavailable.");
  const args = Object.fromEntries(Object.entries(stage.arguments).map(([key, value]) => [key, interpolate(value, data)]));
  boundedValue(args);
  await beforeCall();
  const result = await deps.connectors().call(stage.connectorId, stage.toolName, args, {
    subject: { workspaceId: run.projectId, botId: null }, caller: { kind: "workflow", workflowId: run.definitionId }
  });
  if (result.isError) throw new Error(stage.name + " failed: " + String(toolResultInput(result)).slice(0, 400));
  return { outcome: "complete", output: boundedValue(toolResultInput(result)), summary: stage.toolName + " completed." };
}

export function nextStage(roles: LoopRunRole[], iteration: LoopIteration): LoopRunRole | undefined {
  const last = iteration.results.at(-1);
  if (!last) return roles[0];
  if (last.nextStageId === null) return undefined;
  const index = roles.findIndex(role => role.roleId === last.roleId);
  if (index < 0) throw new Error("Missing workflow stage.");
  if (last.nextStageId === undefined) return roles[index + 1];
  const target = roles.findIndex(role => role.roleId === last.nextStageId);
  if (target <= index) throw new Error("Invalid workflow branch.");
  return roles[target];
}
