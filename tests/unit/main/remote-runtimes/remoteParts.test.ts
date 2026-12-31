import assert from "node:assert/strict";
import test from "node:test";
import { createEventBuffer } from "@main/remote-runtimes/eventBuffer";
import { commandToHost, resultFromHost } from "@main/remote-runtimes/environment";
import { connectionStatus } from "@main/remote-runtimes/connectionStatus";
import { createSessionTokens } from "@main/remote-runtimes/sessionToken";
import { REMOTE_API_VERSION } from "@shared/remote-access/constants";
import type { ConversationEvent, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";

const at = "2026-12-23T10:00:00.000Z";
const event = (cursor: number, conversationId = "a", payload: ConversationEvent["payload"] = { kind: "background-tasks", tasks: [] }): ConversationEvent =>
  ({ schemaVersion: 1, id: `event-${cursor}`, conversationId, cursor, at, payload });
const cursors = (page: { events: ConversationEvent[] } | null) => page?.events.map((entry) => entry.cursor) ?? null;

test("the buffer answers only for the span it holds completely", () => {
  const buffer = createEventBuffer(3);
  assert.equal(buffer.page({ after: 0 }), null, "nothing is known before the stream starts");
  buffer.restart(10);
  buffer.push([event(11), event(12, "b"), event(13)]);
  assert.deepEqual(cursors(buffer.page({ after: 10 })), [11, 12, 13]);
  assert.deepEqual(cursors(buffer.page({ after: 10, conversationId: "a", limit: 1 })), [11]);
  assert.equal(buffer.page({ after: 13 })?.nextCursor, 13);
  assert.equal(buffer.page({ after: 9 }), null);
  assert.equal(buffer.page({ after: 14 }), null);
  buffer.push([event(14)]);
  assert.equal(buffer.page({ after: 10 }), null, "the oldest event was dropped");
  assert.deepEqual(cursors(buffer.page({ after: 11 })), [12, 13, 14]);
  buffer.push([event(16)]);
  assert.equal(buffer.page({ after: 14 }), null, "a missing event must be read, never skipped");
  assert.deepEqual(cursors(buffer.page({ after: 15 })), [16]);
});

test("only typed environment fields are translated", () => {
  const reference = { id: "r", conversationId: "c", environmentId: "local", title: "Chat", indexPath: "/x", capturedAt: at, cursor: 1 };
  const item: TimelineItem = { id: "i", runId: "r", createdAt: at, kind: "message", role: "user", text: '{"environmentId":"local"}', complete: true, threadReferences: [reference] };
  const result = resultFromHost("studio", { kind: "events", page: { schemaVersion: 1, after: 0, nextCursor: 1, events: [event(1, "c", { kind: "item", item })] } });
  assert.ok(result.kind === "events");
  const [{ payload }] = result.page.events;
  assert.ok(payload.kind === "item" && payload.item.kind === "message");
  assert.equal(payload.item.threadReferences?.[0].environmentId, "studio");
  assert.equal(payload.item.text, '{"environmentId":"local"}');
  const submit = { kind: "submit" as const, commandId: "s", conversationId: "c", runId: "r", instruction: "Go" };
  const sent = commandToHost("studio", { ...submit, threadReferences: [{ ...reference, environmentId: "studio" }] });
  assert.ok(sent.kind === "submit"); assert.equal(sent.threadReferences?.[0].environmentId, "local");
  assert.throws(() => commandToHost("studio", { ...submit, threadReferences: [reference] }), /same computer/);
});

test("a computer that needs an update says which side to update", () => {
  const info: RuntimeInfo = { apiVersion: REMOTE_API_VERSION, runtimeVersion: "2.0.0", name: "Studio", environment: "desktop", environmentId: "local", capabilities: ["realtime"], cursor: 0 };
  const status = (value: RuntimeInfo) => connectionStatus({ name: "Studio", registeredAt: at }, { info: { status: "ready", value, refreshing: false }, compatibility: null, connection: { kind: "live" }, infoRetry: "none", liveUpdates: true }, Date.parse(at));
  assert.deepEqual(status({ ...info, capabilities: ["realtime", "threads.control"] }), { status: "online" });
  const older = status(info); assert.ok(older.status === "blocked"); assert.match(older.message, /Update Nora on it/);
  const newer = status({ ...info, apiVersion: REMOTE_API_VERSION + 1 }); assert.ok(newer.status === "blocked"); assert.match(newer.message, /Update Nora on this computer/);
});

test("a computer added moments ago is still connecting, not offline, while its new address settles", () => {
  const unanswered = { info: { status: "error", message: "No answer.", stale: null }, compatibility: null, connection: { kind: "idle" }, infoRetry: "scheduled", liveUpdates: false } as const;
  const after = (minutes: number) => connectionStatus({ name: "Box", registeredAt: at }, unanswered, Date.parse(at) + minutes * 60_000);
  assert.deepEqual(after(1), { status: "connecting" });
  assert.deepEqual(after(5), { status: "offline", message: "No answer." });
});

test("one session token is shared until shortly before it expires", async () => {
  let now = Date.parse(at); let minted = 0;
  const token = createSessionTokens(async () => { minted += 1; return `h.${Buffer.from(JSON.stringify({ exp: now / 1000 + 60 })).toString("base64url")}.${minted}`; }, () => now);
  const account = { userId: "owner", sessionId: "one" };
  const [first, second] = await Promise.all([token(account), token(account)]);
  assert.equal(first, second); assert.equal(minted, 1);
  now += 45_000;
  assert.notEqual(await token(account), first); assert.equal(minted, 2);
  await token({ userId: "owner", sessionId: "two" }); assert.equal(minted, 3);
});
