import assert from "node:assert/strict";
import test from "node:test";
import { findDefaultProvider } from "@shared/conversations/modelDefaults";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

const provider = (kind: NativeProvider["kind"]): NativeProvider => ({ kind, instanceId: kind, label: kind, reportsMcp: false });
const codex = provider("codex"), claude = provider("claude"), cursor = provider("cursor");

async function find(signedIn: readonly NativeProvider[], preferred: NativeProvider | null = null, providers = [codex, claude, cursor]) {
  const read: string[] = [];
  const found = await findDefaultProvider(providers, preferred && { kind: preferred.kind, instanceId: preferred.instanceId, model: "model" },
    async (entry) => { read.push(entry.kind); return signedIn.includes(entry); });
  return { found, read };
}

test("the first signed-in provider is the default, and none after it is started", async () => {
  assert.deepEqual(await find([claude, cursor]), { found: claude, read: ["codex", "claude"] });
});

test("the first provider is the default when nobody is signed in", async () => {
  assert.deepEqual(await find([]), { found: codex, read: ["codex", "claude", "cursor"] });
  assert.deepEqual(await find([], null, []), { found: null, read: [] });
});

test("a configured default is kept without checking it, even while signed out", async () => {
  assert.deepEqual(await find([claude], codex), { found: codex, read: [] });
});
