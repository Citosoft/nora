import assert from "node:assert/strict";
import test from "node:test";
import { ORG_EVENTS_CLOSE, ORG_EVENTS_TIMING, startOrgEventStream } from "@main/org-server/events";
import type { OrgServerEvent } from "@shared/types/org-server/activity.types";
import { flush, manualScheduler, type FakeSocket } from "./fakes";

const ORG_ID = "org_aaaaaaaaaaaaaaaaaaaa";

function harness() {
  const scheduler = manualScheduler();
  const sockets: FakeSocket[] = [];
  const events: OrgServerEvent[] = [];
  const invalidated: string[] = [];
  let ended = 0;
  let tokenCount = 0;
  const stream = startOrgEventStream({
    origin: "https://teams.withnora.run", orgId: ORG_ID, scheduler, random: () => 1,
    tokens: { async token() { tokenCount += 1; return `token-${tokenCount}`; }, invalidate(_audience, token) { invalidated.push(token); } },
    open(url, token, handlers) {
      const socket: FakeSocket = { url, token, sent: [], closed: false, handlers };
      sockets.push(socket);
      return { send: (text) => socket.sent.push(text), close: () => { socket.closed = true; } };
    },
    onEvent: (event) => events.push(event),
    onEnded: () => { ended += 1; }
  });
  const latest = (): FakeSocket => { const socket = sockets.at(-1); assert.ok(socket); return socket; };
  return { stream, scheduler, sockets, events, invalidated, latest, ended: () => ended };
}

test("connects with the server token, forwards valid events and ignores anything else", async () => {
  const h = harness();
  await flush();
  const socket = h.latest();
  assert.equal(socket.url, `wss://teams.withnora.run/v1/orgs/${ORG_ID}/events`);
  assert.equal(socket.token, "token-1");
  socket.handlers.onOpen();
  socket.handlers.onMessage(JSON.stringify({ type: "hello", orgId: ORG_ID, latestSeq: 4 }));
  socket.handlers.onMessage("not json");
  socket.handlers.onMessage(JSON.stringify({ type: "unknown" }));
  socket.handlers.onMessage(JSON.stringify({ type: "org-changed" }));
  assert.deepEqual(h.events.map((event) => event.type), ["hello", "org-changed"]);
});

test("pings idle sockets and reconnects when a ping goes unanswered", async () => {
  const h = harness();
  await flush();
  const socket = h.latest();
  socket.handlers.onOpen();
  h.scheduler.advance(ORG_EVENTS_TIMING.pingIntervalMs);
  assert.deepEqual(socket.sent, ["ping"]);
  socket.handlers.onMessage("pong");
  h.scheduler.advance(ORG_EVENTS_TIMING.pingIntervalMs);
  assert.deepEqual(socket.sent, ["ping", "ping"]);
  h.scheduler.advance(ORG_EVENTS_TIMING.pingIntervalMs);
  assert.equal(socket.closed, true);
  socket.handlers.onClose(1006);
  h.scheduler.advance(ORG_EVENTS_TIMING.reconnectBaseMs);
  await flush();
  assert.equal(h.sockets.length, 2);
});

test("backs off between failed connections and resets after a hello", async () => {
  const h = harness();
  await flush();
  for (const delay of [1_000, 2_000, 4_000]) {
    h.latest().handlers.onClose(1006);
    h.scheduler.advance(delay - 1);
    await flush();
    const before = h.sockets.length;
    h.scheduler.advance(1);
    await flush();
    assert.equal(h.sockets.length, before + 1, `reconnects after ${delay}ms`);
  }
  h.latest().handlers.onMessage(JSON.stringify({ type: "hello", orgId: ORG_ID, latestSeq: 0 }));
  h.latest().handlers.onClose(1006);
  h.scheduler.advance(ORG_EVENTS_TIMING.reconnectBaseMs);
  await flush();
  assert.equal(h.sockets.length, 5);
});

test("a refused token is replaced; removal or a refused org stops the stream for good", async () => {
  const h = harness();
  await flush();
  h.latest().handlers.onClose(ORG_EVENTS_CLOSE.unauthenticated);
  assert.deepEqual(h.invalidated, ["token-1"]);
  h.scheduler.advance(ORG_EVENTS_TIMING.reconnectBaseMs);
  await flush();
  h.latest().handlers.onMessage(JSON.stringify({ type: "removed" }));
  assert.equal(h.latest().closed, true);
  assert.equal(h.ended(), 1);
  h.scheduler.advance(ORG_EVENTS_TIMING.reconnectMaxMs);
  await flush();
  assert.equal(h.sockets.length, 2);

  const refused = harness();
  await flush();
  refused.latest().handlers.onClose(ORG_EVENTS_CLOSE.forbidden);
  assert.equal(refused.ended(), 1);
  assert.equal(refused.scheduler.pending(), 0);
});

test("closing stops reconnecting", async () => {
  const h = harness();
  await flush();
  h.stream.close();
  assert.equal(h.latest().closed, true);
  h.latest().handlers.onClose(1000);
  h.scheduler.advance(ORG_EVENTS_TIMING.reconnectMaxMs);
  await flush();
  assert.equal(h.sockets.length, 1);
});
