import type { SessionUpdate, ToolCall, ToolCallUpdate } from "@agentclientprotocol/sdk";
import type { AcpContinuationDeps, AcpContinuationEntry, AcpContinuationOutcome, AcpContinuationSnapshot, AcpLiveHistoryEntry, AcpReplayedTool } from "@main/types/execution/acp.types";
import { acpStreamText, isAcpDaemonTool } from "./normalize";

const DEFAULT_POLL_INTERVAL_MS = 1_500;
const DEFAULT_MESSAGE_SETTLE_MS = 3_000;
const DEFAULT_THINKING_SETTLE_MS = 45_000;
const DEFAULT_INITIAL_IDLE_SETTLE_MS = 15_000;
const DEFAULT_RUNNING_TOOL_TIMEOUT_MS = 10 * 60_000;

function hasNonEmptyRawOutput(rawOutput: unknown): boolean {
  if (rawOutput === null || rawOutput === undefined) return false;
  if (typeof rawOutput === "string") return rawOutput.trim().length > 0;
  if (Array.isArray(rawOutput)) return rawOutput.length > 0;
  if (typeof rawOutput === "object") {
    return Object.values(rawOutput).some((value) => (typeof value === "string" ? value.trim().length > 0 : value !== null && value !== undefined));
  }
  return true;
}

export function replayedToolHasOutput(update: ToolCall | ToolCallUpdate): boolean {
  if (update.content?.length) {
    for (const entry of update.content) {
      if (entry.type === "diff" || entry.type === "terminal") return true;
      if (entry.content.type !== "text" || entry.content.text.trim().length > 0) return true;
    }
  }
  return hasNonEmptyRawOutput(update.rawOutput);
}

/**
 * True when a replayed tool call is still executing in the agent backend.
 * Standard ACP reports `pending` / `in_progress`; Antigravity's `session/load` replays running tools as `failed` with empty output.
 */
export function isReplayedToolRunning(update: ToolCall | ToolCallUpdate): boolean {
  if (update.status === "pending" || update.status === "in_progress") return true;
  return update.status === "failed" && !replayedToolHasOutput(update);
}

function mergeReplayedTool(previous: ToolCall | ToolCallUpdate, next: ToolCall | ToolCallUpdate): ToolCall | ToolCallUpdate {
  return {
    ...previous,
    ...next,
    title: next.title ?? previous.title,
    kind: next.kind ?? previous.kind,
    status: next.status ?? previous.status,
    rawInput: next.rawInput !== undefined ? next.rawInput : previous.rawInput,
    rawOutput: next.rawOutput !== undefined ? next.rawOutput : previous.rawOutput,
    content: next.content !== undefined ? next.content : previous.content,
    locations: next.locations !== undefined ? next.locations : previous.locations
  };
}

function normalizeReplayToolForEmit(tool: AcpReplayedTool): ToolCall | ToolCallUpdate {
  if (!tool.running) return tool.update;
  return { ...tool.update, status: "in_progress", content: undefined, rawOutput: undefined };
}

function stripPreEndTurnPrefix(entries: readonly AcpContinuationEntry[], preEndTurnToolIds: ReadonlySet<string>,
  preEndTurnTail: readonly AcpLiveHistoryEntry[]): AcpContinuationEntry[] {
  const result: AcpContinuationEntry[] = [];
  let skipping = true;
  let cursor = 0;

  const advancePastConsumedTools = (): void => {
    while (cursor < preEndTurnTail.length && preEndTurnTail[cursor].kind === "tool") cursor++;
  };

  for (const entry of entries) {
    if (!skipping) { result.push(entry); continue; }
    if (entry.kind === "tool" && preEndTurnToolIds.has(entry.tool.toolCallId)) {
      if (cursor < preEndTurnTail.length) {
        const expected = preEndTurnTail[cursor];
        if (expected.kind === "tool" && expected.toolCallId === entry.tool.toolCallId) cursor++;
      }
      continue;
    }
    advancePastConsumedTools();
    const expected = preEndTurnTail[cursor];
    if (expected && (entry.kind === "message" || entry.kind === "reasoning") && entry.kind === expected.kind) {
      const actualTrimmed = entry.text.trim();
      const expectedTrimmed = expected.text.trim();
      if (actualTrimmed === expectedTrimmed) {
        cursor++;
        continue;
      }
      const leadingTrimmed = entry.text.trimStart();
      if (expectedTrimmed.length > 0 && leadingTrimmed.startsWith(expectedTrimmed)) {
        const remainder = leadingTrimmed.slice(expectedTrimmed.length);
        cursor++;
        skipping = false;
        if (remainder.trim().length > 0) result.push({ kind: entry.kind, text: remainder });
        continue;
      }
    }
    skipping = false;
    result.push(entry);
  }
  return result;
}

function snapshotSignature(anchorTools: readonly AcpReplayedTool[], tail: readonly AcpContinuationEntry[]): string {
  const anchors = anchorTools.map((tool) => [tool.toolCallId, tool.running, tool.update.status ?? "", replayedToolHasOutput(tool.update)]);
  const items = tail.map((entry) => {
    switch (entry.kind) {
      case "tool": return ["tool", entry.tool.toolCallId, entry.tool.running, entry.tool.update.status ?? "", replayedToolHasOutput(entry.tool.update)];
      case "message":
      case "reasoning": return [entry.kind, entry.text.length, entry.text.slice(-32)];
      case "plan": return ["plan", entry.entries.map((step) => `${step.status}:${step.content}`)];
    }
  });
  return JSON.stringify({ anchors, items });
}

/**
 * Extracts updates produced after an early `end_turn` from a full `session/load` replay, anchored on the turn's
 * still-running tool call IDs so prior turns and pre-`end_turn` output are never duplicated.
 */
export function extractAcpContinuation(replayed: readonly SessionUpdate[], unsettledToolIds: readonly string[],
  preEndTurnToolIds: ReadonlySet<string>, preEndTurnTail: readonly AcpLiveHistoryEntry[]): AcpContinuationSnapshot {
  const toolMap = new Map<string, { update: ToolCall | ToolCallUpdate; lastIndex: number }>();
  for (let index = 0; index < replayed.length; index++) {
    const update = replayed[index];
    if (update.sessionUpdate !== "tool_call" && update.sessionUpdate !== "tool_call_update") continue;
    const previous = toolMap.get(update.toolCallId);
    toolMap.set(update.toolCallId, { update: previous ? mergeReplayedTool(previous.update, update) : update, lastIndex: index });
  }

  let lastAnchorIndex = -1;
  const anchorTools: AcpReplayedTool[] = [];
  for (const toolCallId of unsettledToolIds) {
    const found = toolMap.get(toolCallId);
    if (!found) continue;
    if (found.lastIndex > lastAnchorIndex) lastAnchorIndex = found.lastIndex;
    anchorTools.push({ toolCallId, update: found.update, running: isReplayedToolRunning(found.update), daemon: isAcpDaemonTool(found.update) });
  }

  if (lastAnchorIndex < 0) {
    return { anchorFound: false, anchorTools: [], tail: [], hasRunningTools: true, anchorSettled: false, signature: "missing-anchor" };
  }

  const rawTail: AcpContinuationEntry[] = [];
  const seenTailTools = new Set<string>();
  const pushText = (kind: "message" | "reasoning", text: string): void => {
    if (!text) return;
    const previous = rawTail.at(-1);
    if (previous && previous.kind === kind) previous.text += text;
    else rawTail.push({ kind, text });
  };

  for (let index = lastAnchorIndex + 1; index < replayed.length; index++) {
    const update = replayed[index];
    switch (update.sessionUpdate) {
      case "agent_message_chunk": pushText("message", acpStreamText(update.content)); break;
      case "agent_thought_chunk": pushText("reasoning", acpStreamText(update.content)); break;
      case "tool_call":
      case "tool_call_update": {
        if (seenTailTools.has(update.toolCallId)) break;
        seenTailTools.add(update.toolCallId);
        const merged = toolMap.get(update.toolCallId)?.update ?? update;
        rawTail.push({ kind: "tool", tool: { toolCallId: update.toolCallId, update: merged,
          running: isReplayedToolRunning(merged), daemon: isAcpDaemonTool(merged) } });
        break;
      }
      case "plan": rawTail.push({ kind: "plan", entries: update.entries }); break;
      default: break;
    }
  }

  const tail = stripPreEndTurnPrefix(rawTail, preEndTurnToolIds, preEndTurnTail);
  const hasRunningAnchor = anchorTools.some((tool) => tool.running && !tool.daemon) || anchorTools.length < unsettledToolIds.length;
  const hasRunningTail = tail.some((entry) => entry.kind === "tool" && entry.tool.running && !entry.tool.daemon);
  const anchorSettled = anchorTools.some((tool) => !tool.running);
  return {
    anchorFound: true,
    anchorTools,
    tail,
    hasRunningTools: hasRunningAnchor || hasRunningTail,
    anchorSettled,
    signature: snapshotSignature(anchorTools, tail)
  };
}

function waitInterruptibly(ms: number, closed: Promise<void>, signal: { cancelled: boolean; onCancel: (fn: () => void) => () => void }): Promise<"tick" | "cancelled" | "closed"> {
  if (signal.cancelled) return Promise.resolve("cancelled");
  return new Promise((resolve) => {
    let done = false;
    const finish = (outcome: "tick" | "cancelled" | "closed"): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      unsubscribe();
      resolve(outcome);
    };
    const timer = setTimeout(() => finish("tick"), ms);
    timer.unref?.();
    const unsubscribe = signal.onCancel(() => finish("cancelled"));
    void closed.then(() => finish("closed"));
  });
}

/**
 * Keeps an ACP turn alive after an early `end_turn` caused by backgrounded tool execution (such as Antigravity's
 * 10-second `run_command` handoff), polling `session/load` until background tools and the agent's follow-up settle.
 */
export async function awaitAcpBackgroundContinuation(deps: AcpContinuationDeps): Promise<AcpContinuationOutcome> {
  const pollIntervalMs = deps.timing?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const messageSettleMs = deps.timing?.messageSettleMs ?? DEFAULT_MESSAGE_SETTLE_MS;
  const thinkingSettleMs = deps.timing?.thinkingSettleMs ?? DEFAULT_THINKING_SETTLE_MS;
  const initialIdleSettleMs = deps.timing?.initialIdleSettleMs ?? DEFAULT_INITIAL_IDLE_SETTLE_MS;
  const runningToolTimeoutMs = deps.timing?.runningToolTimeoutMs ?? DEFAULT_RUNNING_TOOL_TIMEOUT_MS;
  const clock = deps.clock ?? Date.now;

  let cancelWaiters: (() => void)[] = [];
  const signal = {
    cancelled: deps.isCancelled(),
    onCancel: (fn: () => void): (() => void) => {
      cancelWaiters.push(fn);
      return () => { cancelWaiters = cancelWaiters.filter((entry) => entry !== fn); };
    }
  };
  const unregister = deps.registerCancel(() => {
    signal.cancelled = true;
    const waiters = cancelWaiters;
    cancelWaiters = [];
    for (const wake of waiters) wake();
  });

  let closed = false;
  void deps.closed.then(() => { closed = true; });

  let previousSignature: string | null = null;
  let lastChangeAt = clock();
  let sawRunning = false;
  let sawProgress = false;
  let lastEmittedText: { index: number; kind: "message" | "reasoning"; text: string } | null = null;

  const finalizeOpenText = (): void => {
    if (!lastEmittedText) return;
    deps.applyText(lastEmittedText.index, lastEmittedText.kind, lastEmittedText.text, true);
    lastEmittedText = null;
  };

  try {
    for (;;) {
      if (signal.cancelled || deps.isCancelled()) return "interrupted";
      if (closed) return "disconnected";

      let replayed: readonly SessionUpdate[];
      let unregisterLoadCancel: () => void = () => {};
      try {
        const loaded = await Promise.race([
          deps.loadSession().then((updates) => ({ kind: "loaded" as const, updates })),
          deps.closed.then(() => ({ kind: "closed" as const })),
          new Promise<{ kind: "cancelled" }>((resolve) => {
            if (signal.cancelled || deps.isCancelled()) resolve({ kind: "cancelled" });
            else unregisterLoadCancel = signal.onCancel(() => resolve({ kind: "cancelled" }));
          })
        ]);
        if (loaded.kind === "cancelled" || deps.isCancelled()) return "interrupted";
        if (loaded.kind === "closed" || closed) return "disconnected";
        replayed = loaded.updates;
      } catch {
        return closed ? "disconnected" : "completed";
      } finally {
        unregisterLoadCancel();
      }

      const snapshot = extractAcpContinuation(replayed, deps.unsettledToolIds, deps.preEndTurnToolIds, deps.preEndTurnTail);
      for (const anchor of snapshot.anchorTools) {
        if (!anchor.running) deps.applyTool(anchor.update);
      }

      let textIndex = 0;
      let pendingTailText: { index: number; kind: "message" | "reasoning"; text: string } | null = null;
      for (let index = 0; index < snapshot.tail.length; index++) {
        const entry = snapshot.tail[index];
        const isLast = index === snapshot.tail.length - 1;
        if (entry.kind === "tool") {
          deps.applyTool(normalizeReplayToolForEmit(entry.tool));
        } else if (entry.kind === "plan") {
          deps.applyPlan(entry.entries);
        } else {
          const complete = !isLast;
          deps.applyText(textIndex, entry.kind, entry.text, complete);
          if (!complete) pendingTailText = { index: textIndex, kind: entry.kind, text: entry.text };
          textIndex++;
        }
      }
      lastEmittedText = pendingTailText;

      const now = clock();
      if (snapshot.hasRunningTools || !snapshot.anchorFound) sawRunning = true;
      if (previousSignature === null) {
        previousSignature = snapshot.signature;
        if (snapshot.tail.length > 0) sawProgress = true;
        lastChangeAt = now;
      } else if (snapshot.signature !== previousSignature) {
        previousSignature = snapshot.signature;
        sawProgress = true;
        lastChangeAt = now;
      }

      const idleMs = now - lastChangeAt;
      const lastEntry = snapshot.tail.at(-1);
      if (snapshot.anchorFound && !snapshot.hasRunningTools) {
        if (lastEntry?.kind === "message" && idleMs >= messageSettleMs) return "completed";
        if (!sawProgress && !sawRunning && idleMs >= initialIdleSettleMs) return "completed";
        if (idleMs >= thinkingSettleMs) return "completed";
      } else if (idleMs >= runningToolTimeoutMs) {
        return "completed";
      }

      const waited = await waitInterruptibly(pollIntervalMs, deps.closed, signal);
      if (waited === "cancelled" || deps.isCancelled()) return "interrupted";
      if (waited === "closed" || closed) return "disconnected";
    }
  } finally {
    finalizeOpenText();
    unregister();
  }
}
