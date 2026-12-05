import type { ToolUsageInfo } from "@shared/appTypes";

export interface AntigravityUsageBucket {
  id: string;
  name: string;
  window: string;
  remainingFraction: number;
  resetTime: string | null;
}

export interface AntigravityUsageGroup {
  name: string;
  description: string | null;
  buckets: AntigravityUsageBucket[];
}

export interface AntigravityUsagePayload {
  groups: AntigravityUsageGroup[];
}

export interface AntigravityCreditsPayload {
  remainingCredits: number;
  upgradeUri: string | null;
}

export type AntigravityExecFile = (
  file: string,
  args: readonly string[],
  options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    timeout?: number;
    maxBuffer?: number;
  }
) => Promise<{ stdout: string; stderr: string }>;

export interface AntigravityUsageStatusInput {
  title: string;
  executable: string;
  env: NodeJS.ProcessEnv;
  execFileAsync: AntigravityExecFile;
  nowIso: () => string;
}

export type AntigravityUsageStatusResult = Promise<ToolUsageInfo>;
