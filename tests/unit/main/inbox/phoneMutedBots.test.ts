import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPhoneMutedBots, inboxItemBotId } from "@main/inbox/phoneMutedBots";
import { snapshotBot } from "@shared/bots/snapshot";
import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { InboxItem } from "@shared/types/inbox/inbox.types";
import { bot } from "../../shared/bots/fixtures";
import { conversation } from "../nora-tools/fixture";

const NOW = "2026-11-18T12:00:00.000Z";
const finished = (thread: Conversation): InboxItem => ({ kind: "outcome", id: "o", workspaceId: "w", occurredAt: NOW, readAt: null, snoozedUntil: null,
  conversation: thread, run: { id: "r", state: "completed", createdAt: NOW, updatedAt: NOW, failure: null }, preview: null });

test("muted bots survive a restart and can be turned back on", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "nora-muted-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const first = createPhoneMutedBots(directory);
  assert.equal(first.has("rex"), false);
  first.set("rex", true); first.set("nova", true); first.set("nova", false);
  const second = createPhoneMutedBots(directory);
  assert.deepEqual([second.has("rex"), second.has("nova")], [true, false]);
  fs.writeFileSync(path.join(directory, "phone-muted-bots.json"), "{broken");
  t.mock.method(console, "warn", () => {});
  assert.equal(createPhoneMutedBots(directory).has("rex"), false);
});

test("an item belongs to its own bot, or to the bot whose chat its work came from", () => {
  const rex = conversation("rex", { bot: snapshotBot(bot("rex")) });
  const threads: Record<string, Conversation> = { rex, middle: conversation("middle", { parentId: "rex" }), loop: conversation("loop", { parentId: "loop" }) };
  const find = (id: string): Conversation | null => threads[id] ?? null;
  assert.equal(inboxItemBotId(finished(rex), find), "rex");
  assert.equal(inboxItemBotId(finished(conversation("leaf", { parentId: "middle" })), find), "rex");
  assert.equal(inboxItemBotId(finished(conversation("plain")), find), null);
  assert.equal(inboxItemBotId(finished(threads.loop), find), null);
});
