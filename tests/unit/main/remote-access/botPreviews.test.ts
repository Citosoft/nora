import assert from "node:assert/strict";
import test from "node:test";
import { BOT_INTRO_MARKER } from "@shared/bots/intro";
import { withLastMessages } from "@main/remote-access/http/botPreviews";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";

const AT = "2026-12-22T10:00:00.000Z";
const bot = (id: string, chatConversationId: string | null): RemoteBot => ({ id, name: id, role: "", avatar: { seed: 1 }, scope: { kind: "global" }, chatConversationId });
const message = (role: "user" | "assistant", text: string, chatText?: string): TimelineItem =>
  ({ id: `${role}-${text.slice(0, 8)}`, runId: "run", createdAt: AT, kind: "message", role, text, complete: true, ...(chatText ? { chatText } : {}) });
const tool: TimelineItem = { id: "tool", runId: "run", createdAt: AT, kind: "tool", label: "Run", output: "secret output", state: "completed" };

function preview(items: TimelineItem[]) {
  const host = { conversationHistory: () => ({ schemaVersion: 1 as const, conversationId: "chat", cursor: 1, nextBefore: null, scope: "timeline" as const, items }) };
  return withLastMessages(host, [bot("ada", "chat")])[0]?.lastMessage;
}

test("a bot's preview is the newest message, in the user's own words and without tool output", () => {
  assert.deepEqual(preview([message("user", "Hi"), message("assistant", "Hello there"), tool]), { role: "assistant", text: "Hello there", at: AT });
  assert.equal(preview([message("user", "<wrapped>instruction</wrapped>", "Just my words")])?.text, "Just my words");
  assert.equal(preview([message("assistant", "a".repeat(500))])?.text.length, 280);
});

test("the hidden introduction prompt never shows as a message", () => {
  assert.equal(preview([message("user", `${BOT_INTRO_MARKER}\nYou were just created.`)]), null);
});

test("a bot without a chat has no preview and reads no history", () => {
  const host = { conversationHistory: () => { throw new Error("should not read"); } };
  assert.equal(withLastMessages(host, [bot("ada", null)])[0]?.lastMessage, null);
});
