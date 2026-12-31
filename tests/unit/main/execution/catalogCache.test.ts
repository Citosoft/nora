import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ProviderCatalogCache } from "@main/execution/catalogCache";
import type { ProviderCatalog, ProviderCatalogResult } from "@shared/types/provider/catalog.types";

function makeCatalog(overrides: Partial<ProviderCatalog> = {}): ProviderCatalog {
  return {
    kind: "claude",
    instanceId: "local",
    capabilities: {
      resume: true,
      interrupt: true,
      steering: false,
      approvals: true,
      questions: true,
      reasoning: true,
      attachments: true,
      turnChanges: true,
      subagentDetails: true
    },
    models: [
      { id: "claude-sonnet-4-6", name: "Claude Sonnet 4.6", description: "", reasoningEfforts: [], defaultReasoningEffort: null }
    ],
    policies: [{ id: "default", label: "Ask" }],
    connection: "subscription",
    authentication: "present",
    ...overrides
  };
}

test("ProviderCatalogCache deduplicates in-flight reads, serves fresh hits, and revalidates stale entries in background", async () => {
  let clock = 1_000;
  let calls = 0;
  const cache = new ProviderCatalogCache({ freshTtlMs: 5_000, now: () => clock });
  const firstCatalog = makeCatalog();
  const updatedCatalog = makeCatalog({
    models: [{ id: "claude-opus-4-6", name: "Claude Opus 4.6", description: "", reasoningEfforts: [], defaultReasoningEffort: null }]
  });

  const [a, b] = await Promise.all([
    cache.get("claude", "local", async () => { calls++; return { status: "available", catalog: firstCatalog }; }),
    cache.get("claude", "local", async () => { calls++; return { status: "available", catalog: firstCatalog }; })
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, { status: "available", catalog: firstCatalog });
  assert.deepEqual(b, a);

  // Fresh hit does not re-fetch.
  clock += 2_000;
  const fresh = await cache.get("claude", "local", async () => { calls++; return { status: "available", catalog: updatedCatalog }; });
  assert.equal(calls, 1);
  assert.deepEqual(fresh, { status: "available", catalog: firstCatalog });

  // Stale hit returns last-known immediately and refreshes in background.
  clock += 10_000;
  const stale = await cache.get("claude", "local", async () => { calls++; return { status: "available", catalog: updatedCatalog }; });
  assert.deepEqual(stale, { status: "available", catalog: firstCatalog });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(calls, 2);

  const refreshed = await cache.get("claude", "local", async () => { calls++; return { status: "available", catalog: firstCatalog }; });
  assert.deepEqual(refreshed, { status: "available", catalog: updatedCatalog });
  assert.equal(calls, 2);
});

test("ProviderCatalogCache persists to disk and hydrates stale-while-revalidate on restart", async () => {
  const dir = await mkdtemp(join(tmpdir(), "nora-catalog-cache-"));
  const cachePath = join(dir, "provider-catalog-cache.json");
  try {
    const first = new ProviderCatalogCache({ cachePath });
    const saved = makeCatalog({ connection: "subscription" });
    await first.get("claude", "local", async () => ({ status: "available", catalog: saved }));
    await first.flush();

    const restarted = new ProviderCatalogCache({ cachePath });
    let refreshed = false;
    const updated = makeCatalog({ connection: "api" });
    const hydrated = await restarted.get("claude", "local", async () => {
      refreshed = true;
      return { status: "available", catalog: updated };
    });
    assert.equal(hydrated.status, "available");
    if (hydrated.status === "available") assert.equal(hydrated.catalog.connection, "subscription");

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(refreshed, true);
    const afterRefresh = await restarted.get("claude", "local", async () => ({ status: "available", catalog: saved }));
    assert.equal(afterRefresh.status, "available");
    if (afterRefresh.status === "available") assert.equal(afterRefresh.catalog.connection, "api");
    // The refresh writes too; let it finish before its folder is removed.
    await restarted.flush();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ProviderCatalogCache updates account metadata in place and discards invalidated in-flight fetches", async () => {
  const cache = new ProviderCatalogCache();
  await cache.get("claude", "local", async () => ({ status: "available", catalog: makeCatalog({ connection: "subscription", authentication: "present" }) }));

  cache.updateAccount("claude", "local", { connection: "api", authentication: "present" });
  const updated = await cache.get("claude", "local", async () => ({ status: "available", catalog: makeCatalog() }));
  assert.equal(updated.status, "available");
  if (updated.status === "available") assert.equal(updated.catalog.connection, "api");

  cache.invalidate("claude", "local");
  let resolveSlow!: (value: ProviderCatalogResult) => void;
  const slow = new Promise<ProviderCatalogResult>((resolve) => { resolveSlow = resolve; });
  const inFlight = cache.get("claude", "local", () => slow);
  // Invalidate again while fetch is in flight; its result must not repopulate the cache.
  cache.invalidate("claude", "local");
  resolveSlow({ status: "available", catalog: makeCatalog({ connection: "subscription" }) });
  await inFlight;

  let nextCalls = 0;
  const fresh = await cache.get("claude", "local", async () => {
    nextCalls++;
    return { status: "available", catalog: makeCatalog({ connection: "api" }) };
  });
  assert.equal(nextCalls, 1);
  assert.equal(fresh.status, "available");
  if (fresh.status === "available") assert.equal(fresh.catalog.connection, "api");
});

test("ProviderCatalogCache checks a signed-out provider again instead of repeating it", async () => {
  const cache = new ProviderCatalogCache({ freshTtlMs: 60_000, now: () => 1_000 });
  await cache.get("claude", "local", async () => ({ status: "available", catalog: makeCatalog({ authentication: "required" }) }));
  const next = await cache.get("claude", "local", async () => ({ status: "available", catalog: makeCatalog() }));
  assert.equal(next.status === "available" && next.catalog.authentication, "present");
});
