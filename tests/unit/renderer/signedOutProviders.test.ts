import assert from "node:assert/strict";
import test from "node:test";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { checkSignedOut } from "@/components/app/logic/signedOutProviders";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

const provider = (kind: NativeProvider["kind"]) => ({ kind, instanceId: "local", label: kind }) as NativeProvider;
const claude = provider("claude"), codex = provider("codex");
const signedIn = (authentication: string) => ({ status: "available", catalog: { authentication } }) as ModelCatalogState;
const unavailable = { status: "unavailable" } as ModelCatalogState;
const check = (states: [NativeProvider, ModelCatalogState][]) => {
  const known = new Map(states.map(([entry, state]) => [nativeProviderKey(entry), state]));
  return checkSignedOut([claude, codex], (key) => known.get(key) ?? { status: "idle" });
};

test("providers are looked up one at a time until one can be used", () => {
  assert.deepEqual(check([]), { signedOut: [], next: claude });
  assert.deepEqual(check([[claude, signedIn("present")]]), { signedOut: [], next: null });
  assert.deepEqual(check([[claude, signedIn("unknown")]]), { signedOut: [], next: null }, "an unclear sign-in must not block the composer");
  assert.deepEqual(check([[claude, signedIn("required")]]), { signedOut: [], next: codex });
});

test("setup waits for sign-in only when every provider that answers is signed out", () => {
  assert.deepEqual(check([[claude, signedIn("required")], [codex, signedIn("required")]]).signedOut, [claude, codex]);
  assert.deepEqual(check([[claude, signedIn("required")], [codex, signedIn("present")]]).signedOut, []);
  assert.deepEqual(check([[claude, signedIn("required")], [codex, unavailable]]).signedOut, [claude]);
  assert.deepEqual(check([[claude, unavailable], [codex, unavailable]]).signedOut, []);
});
