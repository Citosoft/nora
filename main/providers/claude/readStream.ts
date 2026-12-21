import { ClaudeStreamNormalizer } from "./streamNormalizer";
import type { ClaudeFrame, ClaudeMcpAppLookup, ClaudeMessageStream } from "@main/types/execution/claude.types";
import type { CumulativeSpendMeter } from "@main/types/execution/turnSpend.types";
import { CLAUDE_MCP_TOOL_UI_CAPABILITY, callsClaudeMcpTool } from "./mcpApps";

/** Widget metadata is a nicety; a slow status read must not hold up the transcript for long. */
const MCP_APPS_WAIT_MS = 3000;

async function within<T>(pending: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([pending, new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms); })]);
  } finally { clearTimeout(timer); }
}

/**
 * Reads one turn: delivers completion immediately, then waits up to `drainMs` for the optional prompt suggestion before
 * closing `source`. Closing ends this turn's reading only; the native process's lifetime belongs to its live session.
 */
export async function* readClaudeStream(source: ClaudeMessageStream, drainMs = 5000,
  readThreshold?: () => Promise<number | undefined>, readMcpApps?: () => Promise<ClaudeMcpAppLookup | null>,
  spend?: CumulativeSpendMeter): AsyncGenerator<ClaudeFrame> {
  const normalize = new ClaudeStreamNormalizer(Date.now(), spend);
  // Read once, when the first MCP tool is called: servers connect in the background, so status at init can be incomplete.
  let mcpAppsSupported = false;
  let mcpAppsApplied = false;
  let completed = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    for await (const message of source) {
      let threshold: number | undefined;
      if (message.type === "system" && message.subtype === "init") mcpAppsSupported = !!message.capabilities?.includes(CLAUDE_MCP_TOOL_UI_CAPABILITY);
      if (readMcpApps && mcpAppsSupported && !mcpAppsApplied && callsClaudeMcpTool(message)) {
        mcpAppsApplied = true;
        const lookup = await within(readMcpApps().catch(() => null), MCP_APPS_WAIT_MS, null);
        if (lookup) normalize.useMcpApps(lookup);
      }
      let shouldAwaitSuggestion = false;
      if (message.type === "prompt_suggestion" && !completed) continue;
      if (message.type === "result") {
        if (readThreshold) {
          let policyTimer: ReturnType<typeof setTimeout> | undefined;
          try {
            threshold = await Promise.race([Promise.resolve().then(readThreshold).catch(() => undefined),
              new Promise<undefined>((resolve) => { policyTimer = setTimeout(() => resolve(undefined), 1000); })]);
          } finally { clearTimeout(policyTimer); }
        }
        completed = true;
      }
      for (const frame of normalize.accept(message, threshold)) {
        if (frame.kind === "finished" && frame.status === "completed") shouldAwaitSuggestion = true;
        yield frame;
      }
      if (message.type === "result") {
        // Failed and interrupted turns never yield usable prompt suggestions; end the turn immediately.
        if (!shouldAwaitSuggestion) { source.close(); break; }
        timeout = setTimeout(() => source.close(), drainMs);
        timeout.unref();
      }
      if (message.type === "prompt_suggestion") break;
    }
  } catch (cause) {
    // A failed optional prediction cannot turn a completed task into a connection error.
    if (!completed) throw cause;
  } finally {
    clearTimeout(timeout);
  }
}
