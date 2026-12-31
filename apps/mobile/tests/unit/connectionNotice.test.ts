import { describe, expect, it, vi } from "vitest";
import type { RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { RealtimeStatus } from "@shared/types/remote-access/client/realtime.types";
import type { RuntimeSession, RuntimeSessionSnapshot } from "@shared/types/remote-access/client/runtimeSession.types";
import { connectionTone, currentReachability, onReconnected, stateAfterFailure } from "@/state/connectionHealth";
import { connectionNotice } from "@/state/connectionNotice";

const value: RuntimeInfo = { apiVersion: 1, runtimeVersion: "3.0.0", name: "Mac", environment: "desktop", environmentId: "e", capabilities: [], cursor: 1 };
const snapshot = (connection: RealtimeStatus, patch: Partial<RuntimeSessionSnapshot> = {}): RuntimeSessionSnapshot =>
  ({ info: { status: "ready", value, refreshing: false }, compatibility: null, connection, infoRetry: "none", liveUpdates: true, ...patch });
const waiting = (attempt: number): RealtimeStatus => ({ kind: "waiting", attempt, retryAt: 0, reason: "Connection lost." });
const connecting = (attempt: number): RealtimeStatus => ({ kind: "connecting", attempt, reason: "Connection lost." });
const refused: RealtimeStatus = { kind: "stopped", reason: "forbidden", message: "No access." };
const failedInfo = { status: "error", message: "Not answering.", stale: null } as const;

describe("connection notice", () => {
  it("stays quiet for a first blip, then reads the same between attempts", () => {
    expect(connectionNotice(snapshot(waiting(1)), "Mac")).toBeNull();
    expect(connectionNotice(snapshot(connecting(1)), "Mac")).toBeNull();
    const idle = connectionNotice(snapshot(waiting(2)), "Mac");
    expect(idle).toMatchObject({ title: "Reconnecting to Mac…", message: "Connection lost.", action: "reconnect", busy: false });
    expect(connectionNotice(snapshot(connecting(2)), "Mac")).toEqual({ ...idle, busy: true });
  });

  it("keeps a failed load on screen while it is retried", () => {
    const failed = connectionNotice(snapshot({ kind: "idle" }, { info: failedInfo, infoRetry: "scheduled" }), "Mac");
    expect(failed).toMatchObject({ title: "Can't reach Mac", action: "retry", busy: false });
    expect(connectionNotice(snapshot({ kind: "idle" }, { info: failedInfo, infoRetry: "running" }), "Mac")).toEqual({ ...failed, busy: true });
  });
});

describe("connection health", () => {
  it("never shows a dropped computer as online", () => {
    expect(connectionTone(snapshot({ kind: "live" }))).toBe("success");
    expect(connectionTone(snapshot(waiting(2)))).toBe("attention");
    expect(connectionTone(snapshot(refused))).toBe("danger");
    const online = { status: "online", checkedAt: "then" } as never;
    expect(currentReachability(online, "reconnecting", "now")).toMatchObject({ status: "offline" });
    expect(currentReachability(online, "online", "now")).toBe(online);
  });

  it("holds loaded content and waits for the rest while reconnecting, but reports what won't recover", () => {
    const ready = { status: "ready", value: 1, refreshing: true } as const;
    expect(stateAfterFailure(ready, snapshot(waiting(1)), "x")).toEqual({ ...ready, refreshing: false });
    expect(stateAfterFailure(ready, snapshot(refused), "x")).toEqual({ ...ready, refreshing: false });
    expect(stateAfterFailure({ status: "loading" }, snapshot(waiting(1)), "x")).toEqual({ status: "loading" });
    expect(stateAfterFailure({ status: "loading" }, snapshot(refused), "x")).toMatchObject({ status: "error" });
    expect(stateAfterFailure(ready, snapshot({ kind: "live" }), "x")).toEqual({ status: "error", message: "x", stale: 1 });
  });

  it("announces each return of the connection once", () => {
    let current = snapshot({ kind: "live" });
    let changed = (): void => undefined;
    const session = { getSnapshot: () => current, subscribe: (listener: () => void) => { changed = listener; return () => undefined; } } as Partial<RuntimeSession> as RuntimeSession;
    const returned = vi.fn();
    onReconnected(session, returned);
    for (const connection of [waiting(1), connecting(1), { kind: "live" }, { kind: "live" }] as RealtimeStatus[]) {
      current = snapshot(connection);
      changed();
    }
    expect(returned).toHaveBeenCalledTimes(1);
  });
});
