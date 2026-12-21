import type { LoopDefinition, LoopRun } from "@shared/appTypes";
import fs from "node:fs/promises";
import path from "node:path";
import { MANUAL_WORKFLOW_TRIGGER } from "@shared/loops/triggers";
import type { LoopStore, LoopStoreDeps } from "@main/types/loopStore.types";

async function readJsonFile(filePath: string): Promise<unknown> {
  try {
    return migrateStoredWorkflow(JSON.parse(await fs.readFile(filePath, "utf8")));
  } catch {
    return null;
  }
}

async function writeJsonAtomic(filePath: string, value: object): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temporaryPath, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(temporaryPath, filePath);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function migrateStep(stage: unknown): unknown {
  if (!isRecord(stage)) return stage;
  return { ...stage, type: stage.kind === "writer" || stage.kind === "reviewer" ? "agent" : stage.kind,
    model: typeof stage.model === "string" && stage.model ? stage.model : null };
}

// Migrate the former writer/reviewers format at the persistence boundary only.
function migrateStoredWorkflow(value: unknown): unknown {
  if (!isRecord(value)) return value;
  if (isRecord(value.definition)) {
    return { ...value, roles: Array.isArray(value.roles) ? value.roles.map(migrateStep) : value.roles, definition: migrateStoredWorkflow(value.definition),
      iterations: Array.isArray(value.iterations) ? value.iterations.map((iteration: unknown) => {
        if (!isRecord(iteration)) return iteration;
        const { writerResult, reviewerResults, ...rest } = iteration;
        return { ...rest, results: iteration.results ?? [
          ...(writerResult ? [writerResult] : []), ...(Array.isArray(reviewerResults) ? reviewerResults : [])
        ] };
      }) : value.iterations };
  }
  const { writer, reviewers, ...rest } = value;
  // Definitions saved before triggers existed are manual and disabled; nothing is rewritten on disk.
  const trigger = isRecord(value.trigger) ? value.trigger : MANUAL_WORKFLOW_TRIGGER;
  const stages = Array.isArray(value.stages) ? value.stages : [
    ...(writer ? [writer] : []), ...(Array.isArray(reviewers) ? reviewers : [])
  ];
  return { ...rest, trigger, triggerEnabled: value.triggerEnabled === true && trigger.kind !== "manual",
    stages: stages.map(migrateStep),
    description: typeof value.description === "string" ? value.description : "",
    goalHint: typeof value.goalHint === "string" ? value.goalHint : "",
    defaultGoal: typeof value.defaultGoal === "string" ? value.defaultGoal : "" };
}

function normalizeLoadedRun(value: LoopRun): LoopRun {
  return {
    ...value,
    specPath: value.specPath ?? null,
    taskPath: value.taskPath ?? null,
    handoffPath: value.handoffPath ?? null,
    worktreePath: value.worktreePath ?? null,
    outputLog: value.outputLog ?? "",
    outputEvents: value.outputEvents ?? [],
    limits: value.limits ?? value.definition.limits,
    roles: value.roles.map((role) => ({
      ...role,
      roleId: role.roleId,
      name: role.name,
      toolId: role.toolId,
      model: role.model ?? null,
      instructions: role.instructions,
      ...(role.botId ? { botId: role.botId } : {})
    })),
    iterations: value.iterations
  };
}

function isLoopDefinition(value: unknown): value is LoopDefinition {
  return isRecord(value) && typeof value.id === "string" && typeof value.projectId === "string" &&
    typeof value.name === "string" && Array.isArray(value.stages) && value.stages.length > 0 && isRecord(value.limits);
}

function isLoopRun(value: unknown): value is LoopRun {
  return isRecord(value) && typeof value.id === "string" && typeof value.projectId === "string" &&
    typeof value.status === "string" && isLoopDefinition(value.definition) && Array.isArray(value.roles) &&
    Array.isArray(value.iterations) && Array.isArray(value.events);
}

export function createLoopStore(deps: LoopStoreDeps): LoopStore {
  const definitionsDir = (projectId: string) => deps.resolveStatePath(projectId, ".nora/loops/definitions");
  const runsDir = (projectId: string) => deps.resolveStatePath(projectId, ".nora/loops/runs");

  async function listFiles<T>(directory: string, guard: (value: unknown) => value is T): Promise<T[]> {
    try {
      const names = (await fs.readdir(directory)).filter((name) => name.endsWith(".json"));
      const values = await Promise.all(names.map((name) => readJsonFile(path.join(directory, name))));
      return values.filter(guard);
    } catch {
      return [];
    }
  }

  return {
    async listDefinitions(projectId) {
      return (await listFiles(await definitionsDir(projectId), isLoopDefinition))
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    },
    async saveDefinition(definition) {
      await writeJsonAtomic(path.join(await definitionsDir(definition.projectId), `${definition.id}.json`), definition);
    },
    async deleteDefinition(projectId, definitionId) {
      await fs.rm(path.join(await definitionsDir(projectId), `${definitionId}.json`), { force: true });
    },
    async listRuns(projectId) {
      return (await listFiles(await runsDir(projectId), isLoopRun))
        .map(normalizeLoadedRun)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    },
    async getRun(projectId, runId) {
      const value = await readJsonFile(path.join(await runsDir(projectId), `${runId}.json`));
      if (!isLoopRun(value)) {
        return null;
      }
      return normalizeLoadedRun(value);
    },
    async saveRun(run) {
      await writeJsonAtomic(path.join(await runsDir(run.projectId), `${run.id}.json`), run);
    },
    async deleteRun(projectId, runId) {
      await fs.rm(path.join(await runsDir(projectId), `${runId}.json`), { force: true });
    }
  };
}
