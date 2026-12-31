import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRuntimeClient } from "@shared/remote-access/client/runtimeClient";
import { RemoteRequestError } from "@shared/remote-access/client/remoteRequestError";
import type { FetchLike } from "@shared/types/remote-access/client/http.types";
import { detail } from "./fixtures/conversationFixtures";
import { fakeFetch, json, networkError } from "./fixtures/fakeFetch";

const info = { apiVersion: 1, runtimeVersion: "3.0.0", name: "Studio Mac", environment: "desktop", environmentId: "env-1",
  capabilities: ["conversations.read", "realtime"], cursor: 42 };

function client(fetch: FetchLike, tokens: (string | null)[] = ["token-1", "token-2", "token-3"]) {
  let index = 0;
  return createRuntimeClient({ hostname: "abc123.remote.withnora.run", fetch, timeoutMs: 50, commandTimeoutMs: 50,
    getToken: async () => tokens[Math.min(index++, tokens.length - 1)] ?? null });
}

async function failureOf(promise: Promise<unknown>): Promise<RemoteRequestError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof RemoteRequestError) return error;
    throw error;
  }
  throw new Error("Expected the request to fail");
}

describe("runtimeClient", () => {
  it("reads and patches remote preferences through the validated management API", async () => {
    const settings = { automaticTitles: true, automaticMemory: false, followUp: "queue", toolOutputBudget: "compact" };
    const { fetch, calls } = fakeFetch(() => json(200, settings));
    const runtime = client(fetch);
    assert.deepEqual(await runtime.settings(), settings);
    assert.deepEqual(await runtime.updateSettings({ automaticMemory: false }), settings);
    assert.partialDeepStrictEqual(calls[1], { method: "POST", url: "https://abc123.remote.withnora.run/v1/settings", body: { automaticMemory: false } });
  });

  it("retains bot revisions and scope when sending a save and validates bot replies", async () => {
    const input = { id: "helper", name: "Helper", role: "Review", instructions: "Review work", avatar: { seed: 4 },
      scope: { kind: "global" as const }, revision: 3 };
    const { fetch, calls } = fakeFetch(() => json(200, { bots: [] }));
    const runtime = client(fetch);
    assert.deepEqual(await runtime.botSettings(), []);
    assert.deepEqual(await runtime.saveBot(input), []);
    assert.partialDeepStrictEqual(calls[1], { method: "POST", url: "https://abc123.remote.withnora.run/v1/bot-settings", body: input });
    const invalid = fakeFetch(() => json(200, { bots: [{ id: "partial" }] }));
    assert.equal((await failureOf(client(invalid.fetch).botSettings())).failure.kind, "invalid-response");
  });

  it("sends a fresh bearer token with every request to the runtime origin", async () => {
    const { fetch, calls } = fakeFetch(() => json(200, info));
    const runtime = client(fetch);
    await runtime.info();
    await runtime.info();
    assert.deepEqual(calls.map((call) => call.url), ["https://abc123.remote.withnora.run/v1/runtime/info", "https://abc123.remote.withnora.run/v1/runtime/info"]);
    assert.deepEqual(calls.map((call) => call.headers.Authorization), ["Bearer token-1", "Bearer token-2"]);
  });

  it("names this device to the runtime only when it has a label", async () => {
    const { fetch, calls } = fakeFetch(() => json(200, info));
    await createRuntimeClient({ hostname: "abc123.remote.withnora.run", fetch, timeoutMs: 50, commandTimeoutMs: 50,
      getToken: async () => "token", clientLabel: "iPhone · Nora app" }).info();
    await client(fetch).info();
    assert.deepEqual(calls.map((call) => call.headers["X-Nora-Client"]), ["iPhone · Nora app", undefined]);
  });

  it("fails as signed-out without calling the runtime when no token is available", async () => {
    const { fetch, calls } = fakeFetch(() => json(200, info));
    const error = await failureOf(client(fetch, [null]).info());
    assert.equal(error.failure.kind, "signed-out");
    assert.equal(calls.length, 0);
  });

  it("maps the runtime error envelope to a typed error with its code", async () => {
    const { fetch } = fakeFetch(() => json(409, { error: { code: "conflict", message: "That request was already answered." } }));
    const error = await failureOf(client(fetch).decideAction("req-1", { commandId: "c1", conversationId: "conv-1", response: { kind: "approval", optionId: "allow" } }));
    assert.equal(error.code, "conflict");
    assert.partialDeepStrictEqual(error.failure, { kind: "api", status: 409 });
    assert.equal(error.message, "That request was already answered.");
  });

  it("turns a 401 envelope into a sign-in message", async () => {
    const { fetch } = fakeFetch(() => json(401, { error: { code: "unauthenticated", message: "Token expired" } }));
    const error = await failureOf(client(fetch).projects());
    assert.equal(error.code, "unauthenticated");
    assert.match(error.message, /sign in again/i);
  });

  it("reports a non-envelope error page as an http failure", async () => {
    const { fetch } = fakeFetch(() => new Response("<html>Bad gateway</html>", { status: 502 }));
    const error = await failureOf(client(fetch).tasks());
    assert.deepEqual(error.failure, { kind: "http", status: 502 });
  });

  it("rejects replies that do not match the contract", async () => {
    const { fetch } = fakeFetch(() => json(200, { ...info, apiVersion: "one" }));
    const error = await failureOf(client(fetch).info());
    assert.equal(error.failure.kind, "invalid-response");
  });

  it("rejects a conversation detail with an unknown timeline item kind", async () => {
    const bad = detail(5);
    const { fetch } = fakeFetch(() => json(200, { ...bad, timeline: { ...bad.timeline, items: [{ kind: "hologram" }] } }));
    const error = await failureOf(client(fetch).conversation("conv-1"));
    assert.equal(error.failure.kind, "invalid-response");
  });

  it("reports network failures and timeouts separately", async () => {
    const network = fakeFetch(networkError);
    assert.equal((await failureOf(client(network.fetch).info())).failure.kind, "network");
    const hanging: FetchLike = (_url, init) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
    assert.deepEqual((await failureOf(client(hanging).info())).failure, { kind: "timeout", timeoutMs: 50 });
  });

  it("posts commands with their IDs and returns the receipt", async () => {
    const receipt = { commandId: "cmd-1", conversationId: "conv-1", cursor: 9, acceptedAt: "2026-11-16T10:00:00.000Z" };
    const { fetch, calls } = fakeFetch(() => json(200, { receipt }));
    const result = await client(fetch).sendMessage("conv 1", { commandId: "cmd-1", runId: "run-1", instruction: "Hello" });
    assert.deepEqual(result, receipt);
    assert.partialDeepStrictEqual(calls[0], { method: "POST", url: "https://abc123.remote.withnora.run/v1/conversations/conv%201/messages",
      body: { commandId: "cmd-1", runId: "run-1", instruction: "Hello" } });
    assert.equal(calls[0]?.headers["Content-Type"], "application/json");
  });

  it("builds query strings and the realtime URL", async () => {
    const { fetch, calls } = fakeFetch(() => json(200, { schemaVersion: 1, after: 3, nextCursor: 3, events: [] }));
    const runtime = client(fetch);
    await runtime.events({ after: 3, limit: 200 });
    assert.equal(calls[0]?.url, "https://abc123.remote.withnora.run/v1/events?after=3&limit=200");
    assert.equal(runtime.realtimeUrl("t".repeat(40)), `wss://abc123.remote.withnora.run/v1/realtime?ticket=${"t".repeat(40)}`);
  });

  it("refuses hostnames that are not bare hostnames", () => {
    assert.throws(() => createRuntimeClient({ hostname: "evil.example/path", fetch: fakeFetch(() => json(200, {})).fetch, timeoutMs: 1,
      commandTimeoutMs: 1, getToken: async () => "t" }));
  });
});
