import { describe, expect, it } from "vitest";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { ToolActivity } from "@shared/types/conversation/contracts.types";
import { chatTurnStatus, workingThread } from "@/state/chatWork";
import { at, conversation, header, run, summary } from "../../../../tests/unit/shared/remote-access/client/fixtures/conversationFixtures";

function thread(id: string, parentId: string | null, state: "running" | "completed" | "awaiting-approval" = "running", updatedAt = at): ConversationSummary {
  return summary({ conversation: { ...conversation(id, "Sort the inbox"), parentId, updatedAt }, latestRun: run(`${id}-run`, state, id) });
}
const view = (items: ConversationView["items"] = [], state: "running" | "stopping" = "running"): ConversationView =>
  ({ header: { ...header(1), activeRuns: [run("r", state)] }, items, nextBefore: null, runHistory: { runs: [], nextBefore: null } });
const report: ToolActivity = { id: "report", kind: "tool", runId: "r", createdAt: at, label: "report_activity", state: "completed",
  output: "Reading the newest emails", details: { category: "integration", detail: "nora" } };

describe("what a bot's chat says while it works", () => {
  it("finds the latest working thread of this chat, including delegated ones", () => {
    const later = "2026-11-16T11:00:00.000Z";
    const threads = [thread("chat", null), thread("task", "chat"), thread("helper", "task", "running", later),
      thread("finished", "chat", "completed", later), thread("other", "other-chat", "running", later)];
    expect(workingThread(threads, "chat")?.conversation.id).toBe("helper");
    expect(workingThread([thread("loop-a", "loop-b"), thread("loop-b", "loop-a")], "chat")).toBeNull();
  });

  it("prefers the bot's own words, then the task's name, over a generic label", () => {
    const working = thread("task", "chat");
    expect(chatTurnStatus(view(), working, view([report])).label).toBe("Reading the newest emails…");
    expect(chatTurnStatus(view(), working, view()).label).toBe("Working on “Sort the inbox”…");
    expect(chatTurnStatus(view(), working, null).label).toBe("Working on “Sort the inbox”…");
  });

  it("says when the task waits for the user or the chat is stopping", () => {
    expect(chatTurnStatus(view(), thread("task", "chat", "awaiting-approval"), view([report]))).toEqual({ activity: null, label: "Needs approval" });
    expect(chatTurnStatus(view([], "stopping"), thread("task", "chat"), view([report])).label).toBe("Stopping…");
  });
});
