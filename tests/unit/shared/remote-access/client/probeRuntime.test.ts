import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { probeRuntime } from "@shared/remote-access/client/probeRuntime";
import type { FetchLike } from "@shared/types/remote-access/client/http.types";
import { fakeFetch, json, networkError } from "./fixtures/fakeFetch";

const now = () => new Date("2026-11-16T10:00:00.000Z");
const probe = (fetch: FetchLike, timeoutMs = 100) => probeRuntime({ hostname: "abc123.remote.withnora.run", fetch, getToken: async () => "session-token", timeoutMs, now });

const runtimeInfo = { apiVersion: 1, runtimeVersion: "0.2.2", name: "Desktop", environment: "desktop", environmentId: "local", capabilities: [], cursor: 0 };

describe("probeRuntime", () => {
  it("is online only when the runtime itself answers, using a fresh authenticated session", async () => {
    const { fetch, calls } = fakeFetch(() => json(200, runtimeInfo));
    assert.deepEqual(await probe(fetch), { status: "online", apiVersion: 1, compatible: true, checkedAt: "2026-11-16T10:00:00.000Z" });
    assert.equal(calls[0]?.url, "https://abc123.remote.withnora.run/v1/runtime/info");
    assert.equal(calls[0]?.headers.Authorization, "Bearer session-token");
  });

  it("tells refused access apart from a paused relay", async () => {
    for (const status of [401, 403]) {
      assert.partialDeepStrictEqual(await probe(fakeFetch(() => json(status, { error: { code: status === 401 ? "unauthenticated" : "forbidden", message: "Sign in" } })).fetch), { status: "offline", reason: status === 401 ? "unavailable" : "refused" });
    }
  });

  it("flags an incompatible API version", async () => {
    const { fetch } = fakeFetch(() => json(200, { ...runtimeInfo, apiVersion: 2 }));
    assert.partialDeepStrictEqual(await probe(fetch), { status: "online", compatible: false });
  });

  it("is offline when the tunnel answers for a computer that is off", async () => {
    const { fetch } = fakeFetch(() => new Response("<html>Cloudflare tunnel error 1033</html>", { status: 530 }));
    assert.partialDeepStrictEqual(await probe(fetch), { status: "offline", reason: "unreachable" });
  });

  it("is offline on network errors, timeouts and unexpected replies", async () => {
    assert.partialDeepStrictEqual(await probe(fakeFetch(networkError).fetch), { status: "offline", reason: "unreachable" });
    const hanging: FetchLike = (_url, init) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
    assert.partialDeepStrictEqual(await probe(hanging, 10), { status: "offline", reason: "timeout" });
    assert.partialDeepStrictEqual(await probe(fakeFetch(() => new Response("<html>ok</html>", { status: 200 })).fetch), { status: "offline", reason: "unexpected-reply" });
    assert.partialDeepStrictEqual(await probe(fakeFetch(() => json(503, { error: { code: "unavailable", message: "Disabled" } })).fetch), { status: "offline", reason: "unavailable" });
  });
});
