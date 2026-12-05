import type { ToolUsageDetail, ToolUsagePeriod, ToolUsageWindow } from "@shared/appTypes";
import { getJsonArray, getJsonObject, getNumber, getString } from "../jsonValue";
import type {
  AntigravityCreditsPayload,
  AntigravityUsageBucket,
  AntigravityUsageGroup,
  AntigravityUsagePayload
} from "../types/agent-usage/antigravityUsage.types";
import { clampPercent, formatUsageResetLabel } from "./toolUsageInfo";

const AUTH_ERROR_PATTERN = /\b(not authenticated|not logged in|unauthenticated|unauthorized|sign in|log in|login required)\b/i;

/** Parses JSON from `agy -p ... --output-format json`, tolerating any non-JSON preamble lines on stdout. */
export function parseAntigravityJsonOutput(stdout: string): unknown {
  const trimmed = stdout.trim();
  if (!trimmed) {
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) {
      return null;
    }
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

export function extractAntigravityCommandError(payload: unknown): string | null {
  const root = getJsonObject(payload);
  if (!root) {
    return null;
  }
  const status = getString(root.status);
  if (status && status.toUpperCase() !== "SUCCESS") {
    return getString(root.error) ?? getString(root.response) ?? `Antigravity returned status ${status}.`;
  }
  return null;
}

const parseBucket = (item: unknown): AntigravityUsageBucket | null => {
  const record = getJsonObject(item);
  const id = getString(record?.id);
  const name = getString(record?.name);
  const window = getString(record?.window);
  const remainingFraction = getNumber(record?.remaining_fraction);
  if (!id || !name || !window || remainingFraction === null) {
    return null;
  }
  return {
    id,
    name,
    window,
    remainingFraction,
    resetTime: getString(record?.reset_time)
  };
};

const parseGroup = (item: unknown): AntigravityUsageGroup | null => {
  const record = getJsonObject(item);
  const name = getString(record?.name);
  if (!name) {
    return null;
  }
  const buckets = getJsonArray(record?.buckets)
    .map(parseBucket)
    .filter((bucket): bucket is AntigravityUsageBucket => bucket !== null);
  if (!buckets.length) {
    return null;
  }
  return {
    name,
    description: getString(record?.description),
    buckets
  };
};

/** Reads `command.data.groups` from `agy -p /usage --output-format json`. */
export function parseAntigravityUsagePayload(payload: unknown): AntigravityUsagePayload | null {
  const root = getJsonObject(payload);
  const command = getJsonObject(root?.command);
  if (getString(command?.name) !== "usage") {
    return null;
  }
  const data = getJsonObject(command?.data);
  const groups = getJsonArray(data?.groups)
    .map(parseGroup)
    .filter((group): group is AntigravityUsageGroup => group !== null);
  return { groups };
}

/** Reads `command.data.remaining_credits` from `agy -p /credits --output-format json`. */
export function parseAntigravityCreditsPayload(payload: unknown): AntigravityCreditsPayload | null {
  const root = getJsonObject(payload);
  const command = getJsonObject(root?.command);
  if (getString(command?.name) !== "credits") {
    return null;
  }
  const data = getJsonObject(command?.data);
  const remainingCredits = getNumber(data?.remaining_credits);
  if (remainingCredits === null) {
    return null;
  }
  return {
    remainingCredits,
    upgradeUri: getString(data?.upgrade_uri)
  };
}

const formatGroupScope = (groupName: string): string =>
  groupName
    .trim()
    .replace(/\s+models$/i, "")
    .replace(/\s+and\s+/i, " & ");

const resolveBucketPeriod = (window: string): { period: ToolUsagePeriod; shortLabel: string; baseLabel: string; rank: number } => {
  switch (window.toLowerCase()) {
    case "5h":
    case "session":
      return { period: "session", shortLabel: "S", baseLabel: "Session", rank: 0 };
    case "weekly":
      return { period: "weekly", shortLabel: "W", baseLabel: "Weekly", rank: 1 };
    case "monthly":
      return { period: "monthly", shortLabel: "M", baseLabel: "Monthly", rank: 2 };
    default:
      return { period: "session", shortLabel: "S", baseLabel: window, rank: 3 };
  }
};

/** Antigravity emits Unix epoch (`1970-01-01T00:00:00Z`) for untouched 100% buckets; treat that as no reset time. */
const formatBucketReset = (resetTime: string | null, now: Date): string | null => {
  if (!resetTime) {
    return null;
  }
  const parsed = new Date(resetTime);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= 0) {
    return null;
  }
  return formatUsageResetLabel(parsed, now);
};

/** Orders each group's 5-hour session window before its weekly window so the sidebar rings pick primary limits. */
export function buildAntigravityUsageWindows(usage: AntigravityUsagePayload, now: Date): ToolUsageWindow[] {
  const multiGroup = usage.groups.length > 1;
  return usage.groups.flatMap((group) => {
    const scope = formatGroupScope(group.name);
    return [...group.buckets]
      .sort((left, right) => resolveBucketPeriod(left.window).rank - resolveBucketPeriod(right.window).rank)
      .map((bucket) => {
        const meta = resolveBucketPeriod(bucket.window);
        return {
          id: bucket.id,
          period: meta.period,
          label: multiGroup ? `${meta.baseLabel} · ${scope}` : meta.baseLabel,
          shortLabel: meta.shortLabel,
          percentLeft: clampPercent(bucket.remainingFraction * 100),
          resetsLabel: formatBucketReset(bucket.resetTime, now)
        };
      });
  });
}

export function buildAntigravityUsageDetails(credits: AntigravityCreditsPayload | null): ToolUsageDetail[] {
  if (!credits) {
    return [];
  }
  return [{ label: "AI credits", value: credits.remainingCredits.toLocaleString("en-US") }];
}

export function classifyAntigravityUsageError(error: unknown): { status: "unavailable" | "error"; notice: string } {
  const record = getJsonObject(error);
  const code = getString(record?.code);
  const signal = getString(record?.signal);
  const killed = record?.killed === true;
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const stdout = getString(record?.stdout) ?? "";
  const stderr = getString(record?.stderr) ?? "";
  const combined = `${message}\n${stderr}\n${stdout}`;

  if (code === "ETIMEDOUT" || killed || signal === "SIGTERM" || (error instanceof Error && error.name === "TimeoutError")) {
    return { status: "error", notice: "Antigravity usage timed out." };
  }
  if (AUTH_ERROR_PATTERN.test(combined)) {
    return { status: "unavailable", notice: "Antigravity is not signed in. Open Antigravity to sign in, then check again." };
  }
  return { status: "error", notice: "Antigravity usage could not be read." };
}
