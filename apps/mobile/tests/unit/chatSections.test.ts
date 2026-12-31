import { describe, expect, it } from "vitest";
import { chatSections, isUnfinished, resumableChats, waitingRequestCount } from "@/state/chatSections";
import { conversation, run, summary } from "../../../../tests/unit/shared/remote-access/client/fixtures/conversationFixtures";

const now = new Date(2026, 10, 16, 9, 0);
const chat = (id: string, updated: Date, overrides: Parameters<typeof summary>[0] = {}) =>
  summary({ ...overrides, conversation: { ...conversation(id), updatedAt: updated.toISOString() } });
const early = chat("early", new Date(2026, 10, 16, 0, 5));
const late = chat("late", new Date(2026, 10, 15, 23, 55));
const week = chat("week", new Date(2026, 10, 10, 12));
const old = chat("old", new Date(2026, 9, 1));
const running = chat("running", new Date(2026, 9, 1), { latestRun: run("r", "running") });
const waiting = chat("waiting", new Date(2026, 9, 1), { latestRun: run("r", "running"), pendingRequestCount: 2 });

describe("chat list sections", () => {
  it("puts waiting and running chats first, then groups the rest by calendar day", () => {
    const sections = chatSections([early, late, week, old, running, waiting], now);
    expect(sections.map(({ title, items }) => [title, items.map((item) => item.conversation.id)])).toEqual([
      ["Needs you", ["waiting"]], ["Running", ["running"]], ["Today", ["early"]], ["Yesterday", ["late"]], ["Previous 7 days", ["week"]], ["Earlier", ["old"]]
    ]);
  });

  it("suggests the most pressing chats first and leaves bot chats out", () => {
    const direct = { ...early, conversation: { ...early.conversation, id: "bot", direct: { botId: "b", name: "Bot", avatar: { seed: 1 }, scope: { kind: "global" } } } } as typeof early;
    expect(resumableChats([direct, early, late, waiting], now, 2).map((item) => item.conversation.id)).toEqual(["waiting", "early"]);
  });

  it("counts waiting requests and knows which chats cannot be archived yet", () => {
    expect(waitingRequestCount([early, waiting])).toBe(2);
    expect([early, running, waiting].map(isUnfinished)).toEqual([false, true, true]);
  });
});
