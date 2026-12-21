import type { ToolUsageInfo } from "@shared/appTypes";

export interface CodexRateLimitWindow {
  usedPercent: number;
  resetsAt: number | null;
  windowDurationMins: number | null;
}

export interface CodexCreditsSnapshot {
  hasCredits: boolean;
  unlimited: boolean;
  balance: string | null;
}

export interface CodexRateLimitSnapshot {
  limitId: string | null;
  limitName: string | null;
  planType: string | null;
  primary: CodexRateLimitWindow | null;
  secondary: CodexRateLimitWindow | null;
  credits: CodexCreditsSnapshot | null;
}

export interface CodexRateLimitsResponse {
  rateLimits: CodexRateLimitSnapshot;
  rateLimitsByLimitId: Record<string, CodexRateLimitSnapshot> | null;
}

export interface CodexAccountSummary {
  type: string;
  email: string | null;
  planType: string | null;
}

export interface CodexUsageRpcResult {
  rateLimits: unknown;
  account: unknown;
}

export type CodexUsageRpcQuery = (
  executable: string,
  env: NodeJS.ProcessEnv
) => Promise<CodexUsageRpcResult>;

export interface CodexUsageStatusInput {
  title: string;
  executable: string;
  env: NodeJS.ProcessEnv;
  account: string | null;
  hintLines: string[];
  nowIso: () => string;
  queryRpc?: CodexUsageRpcQuery;
}

export type CodexUsageStatusResult = Promise<ToolUsageInfo>;
