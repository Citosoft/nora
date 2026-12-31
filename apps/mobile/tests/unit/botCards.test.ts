import { describe, expect, it } from "vitest";
import { BOT_INTRO_MARKER } from "@shared/bots/intro";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import { botCards, plainPreview } from "@/state/botCards";
import { buildTimelineEntries } from "@/state/timelineEntries";
import { summary } from "../../../../tests/unit/shared/remote-access/client/fixtures/conversationFixtures";

const bot = (id: string, extra: Partial<RemoteBot> = {}): RemoteBot => ({ id, name: id, role: `${id} role`, avatar: { seed: 1 }, scope: { kind: "global" }, chatConversationId: null, lastMessage: null, ...extra });
const said = (text: string, at: string, role: "user" | "assistant" = "assistant") => ({ text, at, role });

describe("bot cards", () => {
  it("lists recent chats first and leaves new bots in their own order", () => {
    const cards = botCards([bot("new-a"), bot("old", { lastMessage: said("Old", "2026-12-01T00:00:00Z") }), bot("new-b"), bot("recent", { lastMessage: said("Hi", "2026-12-20T00:00:00Z", "user") })], []);
    expect(cards.map((card) => [card.bot.id, card.preview])).toEqual([["recent", "You: Hi"], ["old", "Old"], ["new-a", "new-a role"], ["new-b", "new-b role"]]);
  });

  it("puts a bot waiting for you first and says why instead of its last message", () => {
    const waiting = { ...summary(), pendingRequestCount: 1 };
    const [first] = botCards([bot("recent", { lastMessage: said("Hi", "2099-01-01T00:00:00Z") }),
      bot("waiting", { chatConversationId: waiting.conversation.id, lastMessage: said("May I?", "2026-01-01T00:00:00Z") })], [waiting]);
    expect(first).toMatchObject({ bot: { id: "waiting" }, face: "waiting", preview: "Needs approval" });
  });

  it("keeps Nora first, even above a bot waiting for you", () => {
    const waiting = { ...summary(), pendingRequestCount: 1 };
    expect(botCards([bot("waiting", { chatConversationId: waiting.conversation.id }), bot("nora")], [waiting]).map((card) => card.bot.id)).toEqual(["nora", "waiting"]);
  });

  it("still works with computers that send no last message", () => {
    expect(botCards([bot("a", { lastMessage: undefined, role: "" })], [])[0]).toMatchObject({ preview: "Say hello", at: null });
  });

  it("shows messages without Markdown marks", () => {
    expect(plainPreview("## Done\n\n- **128** tests in `src/a_b.ts`\n- see [the log](https://example.com)")).toBe("Done 128 tests in src/a_b.ts see the log");
  });
});

it("hides the prompt that makes a new bot introduce itself", () => {
  const message = (id: string, role: "user" | "assistant", text: string): TimelineItem => ({ id, runId: "run", createdAt: "2026-12-22T00:00:00Z", kind: "message", role, text, complete: true });
  expect(buildTimelineEntries([message("intro", "user", `${BOT_INTRO_MARKER}\nYou were just created.`), message("hello", "assistant", "Hi, I'm Ada")])).toHaveLength(1);
});
