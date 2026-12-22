import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoConnectionId } from "@/types/demo.types";
import { createDemoConnection } from "@/demo/connection";
import { createMemoryStorage } from "@/demo/memoryStorage";
import { createDemoServices } from "@/demo/services";
import { createPreferencesStore } from "@/preferences/preferencesStore";

async function setup(initial: DemoConnectionId = "online") {
  const storage = createMemoryStorage();
  const connection = createDemoConnection();
  connection.set(initial);
  const services = createDemoServices(storage, createPreferencesStore(storage), () => "id", connection);
  const entry = (await services.directory.list())[0]!;
  const session = services.sessions.get(entry);
  const received: string[] = [];
  session.onEvents((events) => received.push(...events.map(({ payload }) => payload.kind)));
  session.start();
  await vi.advanceTimersByTimeAsync(0);
  return { connection, services, session, entry, received, kind: () => session.getSnapshot().connection.kind };
}

describe("the demo's simulated connection", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("recovers from a brief drop by itself and catches up on what it missed", async () => {
    const demo = await setup();
    expect(demo.kind()).toBe("live");
    await demo.session.client.sendMessage("demo-welcome", { commandId: "c", runId: "r", instruction: "Hello" });
    demo.connection.set("brief-drop");
    expect(demo.kind()).toBe("waiting");
    demo.received.length = 0;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(demo.received).toEqual([]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(demo.connection.current()).toBe("online");
    expect(demo.kind()).toBe("live");
    expect(demo.received).toContain("run");
  });

  it("fails requests while the computer is off and reconnects on demand once it is back", async () => {
    const demo = await setup();
    demo.connection.set("computer-off");
    const failed = expect(demo.session.client.conversations()).rejects.toThrow(/isn't answering/);
    const probe = demo.services.probe(demo.entry.hostname);
    await vi.advanceTimersByTimeAsync(500);
    await failed;
    expect(await probe).toMatchObject({ status: "offline", reason: "unreachable" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(demo.kind()).not.toBe("live");
    demo.connection.set("online");
    demo.session.resume();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(demo.kind()).toBe("live");
  });

  it("stops trying when access was removed, until asked again", async () => {
    const demo = await setup();
    demo.connection.set("access-removed");
    expect(demo.kind()).toBe("stopped");
    demo.connection.set("online");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(demo.kind()).toBe("stopped");
    demo.session.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(demo.kind()).toBe("live");
  });

  it("finds the computer by itself when the app was opened while it was off", async () => {
    const demo = await setup("computer-off");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(demo.session.getSnapshot().info.status).toBe("error");
    demo.connection.set("online");
    await vi.advanceTimersByTimeAsync(31_000);
    expect(demo.session.getSnapshot().info.status).toBe("ready");
    expect(demo.kind()).toBe("live");
  });
});
