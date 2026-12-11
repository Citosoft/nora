import assert from "node:assert/strict";
import test from "node:test";
import { disabledProviderKinds, enabledNativeProviders } from "@/components/app/logic/enabledProviders";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

const providers: NativeProvider[] = [
  { kind: "claude", instanceId: "local", label: "Claude", reportsMcp: true },
  { kind: "claude", instanceId: "work", label: "Claude", reportsMcp: true },
  { kind: "codex", instanceId: "local", label: "Codex", reportsMcp: true },
  { kind: "cursor", instanceId: "local", label: "Cursor", reportsMcp: false }
];

test("enabledNativeProviders excludes all instances of providers disabled in agentCatalog", () => {
  const catalog = [
    { id: "claude", enabled: false },
    { id: "codex", enabled: true },
    { id: "cursor", enabled: false }
  ];
  assert.deepEqual(
    enabledNativeProviders(providers, catalog).map((provider) => `${provider.kind}:${provider.instanceId}`),
    ["codex:local"]
  );
  assert.deepEqual([...disabledProviderKinds(catalog)].sort(), ["claude", "cursor"]);
});

test("enabledNativeProviders keeps all providers when catalog is absent, empty, or all enabled", () => {
  assert.equal(enabledNativeProviders(providers, undefined).length, 4);
  assert.equal(enabledNativeProviders(providers, []).length, 4);
  assert.equal(
    enabledNativeProviders(providers, [
      { id: "claude", enabled: true },
      { id: "codex", enabled: true }
    ]).length,
    4
  );
  assert.equal(disabledProviderKinds(undefined).size, 0);
});
