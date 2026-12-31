import assert from "node:assert/strict";
import test from "node:test";
import { connectRuntimeProviders } from "@main/software-updates/runtimeProviders";
import type { NativeBoot, PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";

function fixture() {
  const requests: PersonalizationRequest["kind"][] = [];
  const boot = { providers: [{ kind: "codex", instanceId: "codex", label: "Codex" }] } as unknown as NativeBoot;
  let failure: Error | null = null;
  const providers = connectRuntimeProviders(() => ({ state: () => boot, async request({ kind }) { requests.push(kind); if (failure) throw failure; return boot; } }));
  return { providers, requests, fail(error: Error) { failure = error; } };
}

test("the runtime looks again only when a provider it could use has turned up", async () => {
  const { providers, requests } = fixture();
  await providers.onFound(["codex", "not-a-runtime-provider"]);
  assert.deepEqual(requests, []);
  await providers.onFound(["codex", "claude"]);
  await providers.onFound(["codex", "claude"]);
  assert.deepEqual(requests, ["refresh-providers"], "one it still does not offer is not looked for every time");
  await providers.onFound(["codex"]);
  await providers.onFound(["codex", "claude"]);
  assert.equal(requests.length, 2, "installed again");
});

test("only providers Nora downloads are installed, and a failure is explained", async () => {
  const { providers, requests, fail } = fixture();
  assert.equal(providers.canInstall("cursor"), false);
  await assert.rejects(providers.install("cursor"), /cannot install this provider/);
  assert.deepEqual(requests, []);
  await providers.install("claude");
  assert.deepEqual(requests, ["install-provider"]);
  fail(new Error("fetch failed"));
  await assert.rejects(providers.install("claude"), /Check the connection and disk space/);
  await assert.rejects(connectRuntimeProviders(() => null).install("claude"), /cannot install/);
});
