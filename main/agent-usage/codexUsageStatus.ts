import { spawn } from "node:child_process";
import type { ToolUsageInfo } from "@shared/appTypes";
import { APP_VERSION } from "@shared/appMeta";
import { z } from "zod";
import { commandLaunch } from "../helpers/commandLaunch";
import { initializedSchema } from "../providers/codex/rpcSchemas";
import { StdioRpc } from "../providers/codex/stdioRpc";
import type { CodexUsageRpcResult, CodexUsageStatusInput } from "../types/agent-usage/codexUsage.types";
import {
  buildCodexUsageDetails,
  buildCodexUsageWindows,
  classifyCodexUsageError,
  parseCodexAccountSummary,
  parseCodexRateLimitsResponse
} from "./codexUsage";
import { createToolUsageInfo } from "./toolUsageInfo";

const CODEX_USAGE_TIMEOUT_MS = 15_000;

async function queryCodexAppServerUsage(executable: string, env: NodeJS.ProcessEnv): Promise<CodexUsageRpcResult> {
  const launch = commandLaunch(executable, ["app-server", "--listen", "stdio://"]);
  const child = spawn(launch.command, launch.args, {
    env,
    stdio: "pipe",
    windowsHide: true,
    windowsVerbatimArguments: launch.windowsVerbatimArguments
  });

  const rpc = new StdioRpc({
    process: child,
    timeoutMs: CODEX_USAGE_TIMEOUT_MS,
    onNotification: () => undefined,
    onRequest: () => Promise.reject(new Error("Unsupported request")),
    onDisconnect: () => undefined
  });

  try {
    await rpc.request(
      "initialize",
      { clientInfo: { name: "nora", title: "Nora", version: APP_VERSION }, capabilities: { experimentalApi: true } },
      initializedSchema
    );
    rpc.notify("initialized", {});

    const [rateLimitsResult, accountResult] = await Promise.allSettled([
      rpc.request("account/rateLimits/read", {}, z.unknown()),
      rpc.request("account/read", {}, z.unknown())
    ]);
    const account = accountResult.status === "fulfilled" ? accountResult.value : null;
    if (rateLimitsResult.status === "rejected") {
      throw Object.assign(
        rateLimitsResult.reason instanceof Error ? rateLimitsResult.reason : new Error(String(rateLimitsResult.reason)),
        { codexAccountPayload: account }
      );
    }
    return { rateLimits: rateLimitsResult.value, account };
  } finally {
    await rpc.close();
  }
}

export async function getCodexUsageStatus(input: CodexUsageStatusInput): Promise<ToolUsageInfo> {
  const fetchedAt = input.nowIso();
  const queryRpc = input.queryRpc ?? queryCodexAppServerUsage;

  try {
    const rpcResult = await queryRpc(input.executable, input.env);
    const accountSummary = parseCodexAccountSummary(rpcResult.account);
    const account = accountSummary?.email ?? input.account;
    const parsed = parseCodexRateLimitsResponse(rpcResult.rateLimits);
    if (!parsed) {
      return createToolUsageInfo({
        status: "error",
        title: input.title,
        account,
        lines: input.hintLines,
        notice: "Codex did not return readable usage data.",
        fetchedAt
      });
    }

    const windows = buildCodexUsageWindows(parsed, new Date(fetchedAt));
    const details = buildCodexUsageDetails(parsed, accountSummary);
    return createToolUsageInfo({
      status: "available",
      title: input.title,
      windows,
      account,
      lines: input.hintLines,
      details,
      ...(windows.length ? {} : { notice: "Codex did not report any usage limits." }),
      fetchedAt
    });
  } catch (error: unknown) {
    const accountPayload =
      error && typeof error === "object" && "codexAccountPayload" in error
        ? (error as { codexAccountPayload?: unknown }).codexAccountPayload
        : null;
    const accountSummary = parseCodexAccountSummary(accountPayload);
    const classified = classifyCodexUsageError(error, accountSummary);
    return createToolUsageInfo({
      status: classified.status,
      title: input.title,
      account: accountSummary?.email ?? input.account,
      lines: input.hintLines,
      notice: classified.notice,
      fetchedAt
    });
  }
}
