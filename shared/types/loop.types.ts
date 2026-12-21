import type { BotSnapshot } from "./bots/bots.types";
import type { AgentPromptSource } from "./agentContext.types";
import type { WorktreeTarget } from "./session.types";
import type { LoopOutputEvent } from "./loopOutput.types";
import type { Approver } from "./org-server/approvals.types";
import type { LoopTrigger } from "./loopTrigger.types";

export type LoopRoleKind = "writer" | "reviewer" | "approval" | "connector-action" | "condition";
export type WorkflowJson = string | boolean | number | null | WorkflowJson[] | { [key: string]: WorkflowJson };
export type WorkflowInput = Record<string, WorkflowJson>;
export type WorkflowData = { trigger: WorkflowInput; steps: Record<string, { output: WorkflowJson }> };
export type WorkflowApprover = Approver | { kind: "me" };
export type StepConfig =
  | { type?: "agent"; kind: "writer" | "reviewer" }
  | { type?: "approval"; kind: "approval" }
  | { type: "connector-action"; kind: "connector-action"; connectorId: string; toolName: string; arguments: WorkflowInput }
  | { type: "condition"; kind: "condition"; expression: string; whenTrue: string | null; whenFalse: string | null };

export interface LoopApprovalConfig {
  approver: WorkflowApprover;
  channels?: ("desktop" | "phone")[];
  onTimeout?: "reject" | "approve" | "cancel";
  expiresInHours?: number;
  /** Optional workspace-relative text/Markdown file paths to snapshot and attach for the approver. */
  reviewFiles?: string[];
}

export interface PersonalApproval {
  id: string;
  roleId: string;
  title: string;
  message: string;
  requestedAt: string;
  expiresAt: string;
  channels: ("desktop" | "phone")[];
}

export interface LoopPendingApproval {
  server: string;
  orgId: string;
  orgName: string;
  approvalId: string;
  roleId: string;
  title: string;
  requestedAt: string;
  expiresAt: string;
}

export interface LoopReviewLink {
  label: string;
  url: string;
}

export type LoopRoleDefinition = StepConfig & StageFields & { id: string };
interface StageFields {
  name: string;
  toolId: string;
  /** Explicit provider instance; absent selects the installed instance for this kind. */
  instanceId?: string | null;
  /** Model id for the thread runtime, or null to select its default model. */
  model: string | null;
  instructions: string;
  /** Saved bot identity; resolved and frozen into run instructions at launch. */
  botId?: string | null;
  /** Earlier work stage to retry after a rejected or incomplete result; absent returns to stage 1. */
  reworkStageId?: string | null;
  /** Approval routing when `kind === "approval"`; routed through the user's active organisation. */
  approval?: LoopApprovalConfig | null;
}

export interface LoopLimits {
  maxIterations: number;
  maxDurationMs: number;
  roleTimeoutMs: number;
  /** Optional per-stage USD spending cap when the provider supports it. */
  maxBudgetUsd?: number | null;
  /** Optional per-stage API-side token task budget when the provider supports it. */
  taskBudgetTokens?: number | null;
}

export interface LoopDefinition {
  id: string;
  projectId: string;
  name: string;
  /** Optional free-text summary of what the workflow is for; empty when unset. */
  description: string;
  /** What a run asks for, shown as the goal prompt when the workflow is run; empty when unset. */
  goalHint: string;
  /** A goal every run starts with, for workflows that repeat the same job; empty means ask for a goal each run. */
  defaultGoal: string;
  stages: LoopRoleDefinition[];
  limits: LoopLimits;
  /** What starts this workflow; stored definitions without one are `manual`. */
  trigger: LoopTrigger;
  /** Whether a non-manual trigger is armed. New automatic triggers start paused so nothing runs before the owner turns it on. */
  triggerEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type LoopRunStatus = "preparing" | "running" | "pausing" | "paused" | "completed" | "cancelled";
export type LoopRoleOutcome = "continue" | "complete" | "approve" | "changes_requested";

export type LoopRunRole = StepConfig & StageFields & {
  roleId: string;
  botSnapshot?: BotSnapshot;
  conversationId?: string;
}

export interface LoopRoleResult {
  output?: WorkflowJson;
  nextStageId?: string | null;
  roleId: string;
  outcome: LoopRoleOutcome;
  summary: string;
  completedAt: string;
  /** Optional workspace-relative files the stage flagged for human review. */
  reviewFiles?: string[];
  /** Optional http/https links (e.g. PRs, docs, previews) the stage flagged for human review. */
  links?: LoopReviewLink[];
}

export interface LoopIteration {
  number: number;
  startedAt: string;
  completedAt: string | null;
  results: LoopRoleResult[];
}

export type LoopRunEventKind = "created" | "role_started" | "role_finished" | "paused" | "resumed" | "completed" | "cancelled" | "error";

export interface LoopRunEvent {
  id: string;
  kind: LoopRunEventKind;
  createdAt: string;
  message: string;
  roleId: string | null;
  iteration: number | null;
}

export interface LoopRun {
  triggerInput?: WorkflowInput;
  pendingAction?: string | null;
  id: string;
  projectId: string;
  definitionId: string;
  definition: LoopDefinition;
  objective: string;
  specPath: string | null;
  taskPath: string | null;
  handoffPath: string | null;
  limits: LoopLimits;
  status: LoopRunStatus;
  stopReason: string | null;
  sessionId: string | null;
  worktreeId: string | null;
  worktreePath: string | null;
  outputLog: string;
  outputEvents: LoopOutputEvent[];
  roles: LoopRunRole[];
  iterations: LoopIteration[];
  events: LoopRunEvent[];
  activeRoleId: string | null;
  activeToken: string | null;
  /** Active organisation approval this run is currently waiting on, when paused on an approval stage. */
  personalApproval?: PersonalApproval | null;
  pendingApproval?: LoopPendingApproval | null;
  /** Cumulative milliseconds spent waiting on human organisation approvals (excluded from execution duration limits). */
  approvalWaitMs?: number;
  createdAt: string;
  startedAt: string | null;
  updatedAt: string;
  completedAt: string | null;
}

export interface SaveLoopDefinitionPayload {
  projectId: string;
  /** `trigger` and `triggerEnabled` default to a manual, disabled trigger when omitted. */
  definition: Omit<LoopDefinition, "projectId" | "createdAt" | "updatedAt" | "trigger" | "triggerEnabled" | "goalHint" | "defaultGoal"> &
    Partial<Pick<LoopDefinition, "createdAt" | "trigger" | "triggerEnabled" | "goalHint" | "defaultGoal">>;
}

export interface StartLoopRunPayload {
  triggerInput?: WorkflowInput;
  projectId: string;
  definitionId: string;
  objective: string;
  specPath?: string | null;
  taskPath?: string | null;
  handoffPath?: string | null;
  limits?: LoopLimits;
  target: WorktreeTarget;
  branchCheckout?: { mode: "existing" | "new"; branchName: string } | null;
  worktreeBranch?: { prefix: string; name: string } | null;
  prepareWorktree?: boolean;
  prepareCommand?: string;
  launchSource?: AgentPromptSource;
}

export interface ReportLoopStagePayload {
  output?: WorkflowJson;
  projectId: string;
  runId: string;
  roleId: string;
  conversationId: string;
  attemptId: string;
  outcome: LoopRoleOutcome;
  summary: string;
  reviewFiles?: string[];
  links?: LoopReviewLink[];
}
