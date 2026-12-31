import { describe, expect, it } from "vitest";
import { deriveExecutionState } from "@/state/executionState";
import { capabilityGate, evaluateCompatibility } from "@shared/remote-access/client/runtimeCompatibility";
import { buildTimelineEntries, closingMessageIds, timelineEntryKey } from "@/state/timelineEntries";
import { at, message, run, summary } from "../../../../tests/unit/shared/remote-access/client/fixtures/conversationFixtures";

const info = { apiVersion: 1, runtimeVersion: "3.0.0", name: "Mac", environment: "desktop" as const, environmentId: "env", capabilities: ["realtime"], cursor: 1 };

describe("conversation state helpers", () => {
  it("derives execution state with pending requests first", () => {
    expect(deriveExecutionState(summary({ latestRun: run("r", "running"), pendingRequestCount: 1 })).kind).toBe("needs-approval");
    expect(deriveExecutionState(summary({ latestRun: run("r", "awaiting-input"), pendingRequestCount: 1 })).kind).toBe("needs-input");
    expect(deriveExecutionState(summary({ latestRun: run("r", "completed"), queuedCount: 2 })).kind).toBe("queued");
    expect(deriveExecutionState(summary({ latestRun: run("r", "failed") })).kind).toBe("failed");
    expect(deriveExecutionState(summary({ latestRun: run("r", "completed") })).label).toBe("Done");
    expect(deriveExecutionState(summary()).kind).toBe("idle");
  });

  it("gates features on API version and capabilities", () => {
    expect(evaluateCompatibility({ ...info, apiVersion: 2 }).compatible).toBe(false);
    expect(capabilityGate(info, "realtime")).toEqual({ enabled: true, reason: null });
    expect(capabilityGate(info, "actions.decide").enabled).toBe(false);
    expect(capabilityGate(null, "realtime").enabled).toBe(false);
  });

  it("offers copy and share only on a finished turn's last reply", () => {
    const done = (id: string, runId: string) => ({ ...message(id, id, runId), complete: true });
    const items = [done("a1", "a"), done("a2", "a"), done("b1", "b"), message("c1", "still writing", "c")];
    expect([...closingMessageIds(items, new Set(["b"]))]).toEqual(["a2"]);
  });

  it("nests subagent tool calls under their subagent", () => {
    const entries = buildTimelineEntries([
      { id: "s", runId: "r", createdAt: at, kind: "subagent", label: "Research", nativeId: "agent-1", state: "running" },
      { id: "t1", runId: "r", createdAt: at, kind: "tool", label: "Search", output: "", state: "completed", details: { category: "search", parentId: "agent-1" } },
      { id: "t2", runId: "r", createdAt: at, kind: "tool", label: "Read", output: "", state: "completed" }
    ]);
    expect(entries.map((entry) => entry.kind === "subagent" ? `subagent:${entry.children.map((child) => child.id).join(",")}` : timelineEntryKey(entry)))
      .toEqual(["subagent:t1", "tools:r"]);
  });
});
