import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeSession } from "@shared/remote-access/client/runtimeSession";
import type { RealtimeConnection, RealtimeListener } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeClient } from "@shared/types/remote-access/client/runtimeClient.types";
import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import { event, message } from "./fixtures/conversationFixtures";
import { flush } from "./fixtures/realtimeHarness";

const baseInfo: RuntimeInfo = { apiVersion: 1, runtimeVersion: "3.0.0", name: "Mac", environment: "desktop", environmentId: "env-1",
  capabilities: ["conversations.read", "realtime", "events.replay"], cursor: 77 };

function unused(): never {
  throw new Error("not used in this test");
}

function setup(info: RuntimeInfo | Error) {
  const started: number[] = [];
  let listener: RealtimeListener | null = null;
  const connected: Date[] = [];
  // Recorded, not run: a real timer would retry an unreachable runtime forever and keep the test process alive.
  const retries = new Set<() => void>();
  const client: RuntimeClient = {
    origin: "https://abc123.remote.withnora.run",
    info: async () => {
      if (info instanceof Error) throw info;
      return info;
    },
    uploadAttachment: unused, settings: unused, updateSettings: unused, botSettings: unused, saveBot: unused, botRoutines: unused, updateBotRoutine: unused, botNotifications: unused, setBotNotifications: unused,
    providerOptions: unused, providerUsage: unused, projects: unused, bots: unused, createBotChat: unused, conversations: unused, conversation: unused, timeline: unused, tasks: unused, events: unused,
    botDefinitions: unused, botAllowance: unused, software: unused, computerRoutines: unused, realtimeTicket: unused, realtimeUrl: unused, createConversation: unused, sendMessage: unused, decideAction: unused, cancelTask: unused, updateConversation: unused, inbox: unused, updateInbox: unused, respondOrgApproval: unused, readOrgThread: unused, replyOrgThread: unused, workspaces: unused, workbench: unused, terminalUrl: unused, agentAccounts: unused, connectors: unused, threadHost: unused, executeThread: unused, readThread: unused
  };
  const session = createRuntimeSession({
    schedule: (callback) => {
      retries.add(callback);
      return () => { retries.delete(callback); };
    },
    runtimeId: "rt", hostname: "abc123.remote.withnora.run", client, now: () => new Date("2026-11-16T10:00:00.000Z"),
    onConnected: (at) => connected.push(at),
    createConnection: (_deps, realtimeListener): RealtimeConnection => {
      listener = realtimeListener;
      return { start: (after) => started.push(after), stop: () => undefined, resume: () => undefined, status: () => ({ kind: "idle" }), cursor: () => 0 };
    }
  });
  return { session, started, connected, retries, emit: () => listener };
}

describe("runtime session", () => {
  it("starts realtime from the runtime's cursor and fans events out to subscribers", async () => {
    const { session, started, connected, emit } = setup(baseInfo);
    const received: number[] = [];
    session.onEvents((events) => received.push(...events.map((entry) => entry.cursor)));
    session.start();
    await flush();
    assert.deepEqual(started, [77]);
    assert.equal(connected.length, 1);
    assert.partialDeepStrictEqual(session.getSnapshot(), { info: { status: "ready" }, liveUpdates: true, compatibility: { compatible: true } });
    emit()?.onEvents([event(78, { kind: "item", item: message("i", "hi") })]);
    assert.deepEqual(received, [78]);
  });

  it("degrades without realtime when the capability is missing or the API version differs", async () => {
    const noRealtime = setup({ ...baseInfo, capabilities: ["conversations.read"] });
    noRealtime.session.start();
    await flush();
    assert.deepEqual(noRealtime.started, []);
    assert.equal(noRealtime.session.getSnapshot().liveUpdates, false);

    const newer = setup({ ...baseInfo, apiVersion: 2 });
    newer.session.start();
    await flush();
    assert.deepEqual(newer.started, []);
    assert.partialDeepStrictEqual(newer.session.getSnapshot().compatibility, { compatible: false });
  });

  it("reports an unreachable runtime as an error, never as connected", async () => {
    const { session, started, connected, retries } = setup(new Error("offline"));
    session.start();
    await flush();
    assert.partialDeepStrictEqual(session.getSnapshot().info, { status: "error" });
    assert.deepEqual(started, []);
    assert.deepEqual(connected, []);
    assert.equal(session.getSnapshot().infoRetry, "scheduled");
    assert.equal(retries.size, 1);
    session.dispose();
    assert.equal(retries.size, 0);
  });
});
