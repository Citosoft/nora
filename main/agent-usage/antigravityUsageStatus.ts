import type { ToolUsageInfo } from "@shared/appTypes";
import os from "node:os";
import type { AntigravityUsageStatusInput } from "../types/agent-usage/antigravityUsage.types";
import {
  buildAntigravityUsageDetails,
  buildAntigravityUsageWindows,
  classifyAntigravityUsageError,
  extractAntigravityCommandError,
  parseAntigravityCreditsPayload,
  parseAntigravityJsonOutput,
  parseAntigravityUsagePayload
} from "./antigravityUsage";
import { createToolUsageInfo } from "./toolUsageInfo";

/** Each `agy -p` invocation boots the embedded language server (~15-18s), so allow enough headroom. */
const ANTIGRAVITY_USAGE_TIMEOUT_MS = 30_000;
const ANTIGRAVITY_USAGE_MAX_BUFFER = 1024 * 1024;

const runAgyCommand = (input: AntigravityUsageStatusInput, slashCommand: "/usage" | "/credits") =>
  input.execFileAsync(input.executable, ["-p", slashCommand, "--output-format", "json"], {
    cwd: os.homedir(),
    env: input.env,
    timeout: ANTIGRAVITY_USAGE_TIMEOUT_MS,
    maxBuffer: ANTIGRAVITY_USAGE_MAX_BUFFER
  });

export async function getAntigravityUsageStatus(input: AntigravityUsageStatusInput): Promise<ToolUsageInfo> {
  const [usageResult, creditsResult] = await Promise.allSettled([
    runAgyCommand(input, "/usage"),
    runAgyCommand(input, "/credits")
  ]);
  const fetchedAt = input.nowIso();

  if (usageResult.status === "rejected") {
    const classified = classifyAntigravityUsageError(usageResult.reason);
    return createToolUsageInfo({
      status: classified.status,
      title: input.title,
      notice: classified.notice,
      fetchedAt
    });
  }

  const parsedUsage = parseAntigravityJsonOutput(usageResult.value.stdout);
  const commandError = extractAntigravityCommandError(parsedUsage);
  if (commandError) {
    const classified = classifyAntigravityUsageError(commandError);
    return createToolUsageInfo({
      status: classified.status,
      title: input.title,
      notice: classified.notice,
      fetchedAt
    });
  }

  const usage = parseAntigravityUsagePayload(parsedUsage);
  if (!usage) {
    return createToolUsageInfo({
      status: "error",
      title: input.title,
      notice: "Antigravity did not return readable usage data.",
      fetchedAt
    });
  }

  const credits = creditsResult.status === "fulfilled"
    ? parseAntigravityCreditsPayload(parseAntigravityJsonOutput(creditsResult.value.stdout))
    : null;
  const windows = buildAntigravityUsageWindows(usage, new Date(fetchedAt));
  const details = buildAntigravityUsageDetails(credits);

  return createToolUsageInfo({
    status: "available",
    title: input.title,
    windows,
    details,
    ...(windows.length ? {} : { notice: "Antigravity did not report any usage limits." }),
    fetchedAt
  });
}
