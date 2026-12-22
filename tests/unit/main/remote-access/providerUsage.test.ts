import assert from "node:assert/strict";
import test from "node:test";
import type { ToolUsageInfo } from "@shared/appTypes";
import { providerUsageResponseSchema, RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import { createProviderUsageReader } from "@main/remote-access/providerUsage";
import { runtimeFixture } from "./runtimeFixture";

const info: ToolUsageInfo = {
  status: "available", title: "Codex usage", account: "someone@example.com", lines: ["Account: someone@example.com"], rawOutput: "raw provider output",
  windows: [{ id: "weekly", period: "weekly", label: "Weekly", shortLabel: "W", percentLeft: 40, resetsLabel: "Mon 9:00" }],
  details: [{ label: "Plan", value: "Pro" }], fetchedAt: "2026-11-16T10:00:00.000Z"
};

test("phones get plan limits without the account or raw provider output", async (t) => {
  const f = runtimeFixture(t);
  f.options.providerUsage = async () => info;
  const body = await (await f.request(RUNTIME_ROUTES.providerUsage)).text();
  assert.doesNotMatch(body, /someone@example\.com|raw provider output/);
  assert.deepEqual(providerUsageResponseSchema.parse(JSON.parse(body)).providers, [{
    kind: "codex", label: "Codex", status: "available", notice: null, fetchedAt: info.fetchedAt,
    windows: [{ id: "weekly", period: "weekly", label: "Weekly", percentLeft: 40, resetsLabel: "Mon 9:00" }],
    details: [{ label: "Plan", value: "Pro" }]
  }]);
});

test("one failing provider does not hide the others, and providers without usage are left out", async (t) => {
  const f = runtimeFixture(t);
  f.boot.providers.push({ kind: "codex", instanceId: "account-b", label: "Codex B", reportsMcp: true },
    { kind: "claude", instanceId: "default", label: "Claude", reportsMcp: true }, { kind: "goose", instanceId: "default", label: "Goose", reportsMcp: true });
  f.options.providerUsage = async (kind) => {
    if (kind === "claude") throw new Error("secret transport detail");
    return kind === "codex" ? info : null;
  };
  const { providers } = providerUsageResponseSchema.parse(await (await f.request(RUNTIME_ROUTES.providerUsage)).json());
  assert.deepEqual(providers.map(({ kind, status }) => [kind, status]), [["codex", "available"], ["claude", "error"]]);
  assert.equal(providers[1]?.notice, "Couldn't read Claude usage on this computer.");
});

test("usage is only offered by computers that can read it", async (t) => {
  const f = runtimeFixture(t);
  const capabilities = async (): Promise<string[]> => (await (await f.request(RUNTIME_ROUTES.info)).json()).capabilities;
  assert.equal((await capabilities()).includes("providers.usage"), false);
  assert.notEqual((await f.request(RUNTIME_ROUTES.providerUsage)).status, 200);
  f.options.providerUsage = async () => null;
  assert.equal((await capabilities()).includes("providers.usage"), true);
});

test("reads are shared while fresh, including failures", async () => {
  let now = 0;
  const calls: string[] = [];
  const read = createProviderUsageReader({ now: () => now, maxAgeMs: 60_000, waitMs: 1_000, read: async (kind) => {
    calls.push(kind);
    if (kind === "claude") throw new Error("Rate limited");
    return info;
  } });
  await Promise.all([read("codex"), read("codex")]);
  await assert.rejects(read("claude"));
  now = 59_999;
  await read("codex");
  await assert.rejects(read("claude"));
  assert.deepEqual(calls, ["codex", "claude"]);
  now = 60_000;
  await read("codex");
  assert.deepEqual(calls, ["codex", "claude", "codex"]);
});

test("a slow provider is reported as pending, then served from the same read", async () => {
  let finish: (value: ToolUsageInfo) => void = () => undefined;
  let calls = 0;
  const read = createProviderUsageReader({ now: () => 0, maxAgeMs: 60_000, waitMs: 5, read: () => {
    calls += 1;
    return new Promise((resolve) => { finish = resolve; });
  } });
  const pending = await read("antigravity");
  assert.equal(pending?.status, "unavailable");
  assert.match(pending?.notice ?? "", /Still checking/);
  finish(info);
  assert.equal(await read("antigravity"), info);
  assert.equal(calls, 1);
});
