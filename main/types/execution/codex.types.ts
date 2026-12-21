import type { NoraRunContextResolver } from "@main/types/nora-tools/noraTools.types";
import type { EmitProviderUpdate, ProviderExecution } from "./provider.types";
import type { JsonValue } from "./rpc.types";
import type { ApprovalRequest, ContextReading, ExecutionUsage, RequestResponse, SubagentActivity, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { z } from "zod";
import type { elicitationSchema, modelListSchema, rateLimitsEventSchema, usageEventSchema } from "@main/providers/codex/nativeSchemas";
import type { TurnAttachmentReader } from "./turnInput.types";

export type CodexElicitation = z.infer<typeof elicitationSchema>;
export type CodexRateLimits = z.infer<typeof rateLimitsEventSchema>["rateLimits"];
export type CodexModelPage = z.infer<typeof modelListSchema>;
export type CodexTokenBreakdown = z.infer<typeof usageEventSchema>["tokenUsage"]["total"];
export interface CodexRolloutUsage { total: ExecutionUsage; context: ContextReading | null; }
export interface CodexUsageUpdate { baseline: ExecutionUsage | null; usage: ExecutionUsage | null; }

export interface CodexPolicy {
  approvalPolicy: "untrusted" | "on-failure" | "on-request" | "never";
  sandbox: "read-only" | "workspace-write" | "danger-full-access";
  /** Who answers approval requests; `auto_review` hands them to Codex's reviewer agent. Defaults to the user. */
  approvalsReviewer?: "user" | "auto_review";
}
export interface CodexOptions {
  /** Nora's per-run additions: its tool server and run guidance such as a bot's notes. */
  runContext?: NoraRunContextResolver;
  compactToolOutput?: () => boolean;
  /** Reads files attached to user messages; images go to Codex as `localImage` input. */
  attachments: TurnAttachmentReader;
  instanceId: string;
  executable: string;
  arguments?: string[];
  environment?: NodeJS.ProcessEnv;
  policies: Readonly<Record<string, CodexPolicy>>;
  now: () => string;
  requestLifetimeMs?: number;
  /** Closes the idle codex app-server subprocess after this many ms with no active turns. */
  idleCloseMs?: number;
}
export interface CodexActive extends ProviderExecution {
  emit: EmitProviderUpdate;
  nativeThreadId: string | null;
  nativeTurnId: string | null;
  items: Map<string, TimelineItem>;
  usage: ExecutionUsage | null;
  usageBaseline: ExecutionUsage | null;
  ready: Promise<string>;
  resolveReady: (id: string) => void;
  rejectReady: (error: Error) => void;
  /** The user chose to switch this thread to auto-review; it takes effect from the next turn, so later prompts stop offering it. */
  autoReviewChosen: boolean;
}
export interface CodexPendingRequest {
  attemptId: string;
  /** Turns the user's answer into the native reply, or throws when it does not fit what was asked. */
  reply(response: RequestResponse): JsonValue;
  resolve: (response: JsonValue) => void;
  reject: (error: Error) => void;
}

export interface CodexApproval {
  request: Pick<ApprovalRequest, "title" | "details" | "options">;
  decisions: Readonly<Record<string, JsonValue>>;
}

/** Config layer type (`user`, `project`, `system`, …) keyed by each `mcp_servers.*` config path. */
export type CodexMcpOrigins = Readonly<Record<string, string>>;

/** What the Codex subagent normalizer needs from the active turn to merge an agent's latest state. */
export interface CodexSubagentContext {
  runId: string;
  now: string;
  complete: boolean;
  /** The agent's most recent item in this thread, from any turn. */
  find(nativeId: string): SubagentActivity | undefined;
}
export interface CodexSubagentUpdate {
  items: SubagentActivity[];
  /** True when the native item only describes agents and should not also appear as a tool. */
  replacesTool: boolean;
}

/** An app-server `localImage` user input item; Codex reads and uploads the file itself. */
export type CodexLocalImageInput = { type: "localImage"; path: string };
export type CodexUserInput = { type: "text"; text: string } | CodexLocalImageInput;
