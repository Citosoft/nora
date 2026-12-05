import assert from "node:assert/strict";
import test from "node:test";
import { resolveBotRunnableBinding } from "@main/bots/conversations/runner";
import type { BotBinding } from "@shared/types/bots/bots.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { BotConversationHost } from "@main/types/bots/conversations.types";
import { bot } from "../../shared/bots/fixtures";
import { fakeHost } from "./fakeHost";

const ref: WorkspaceRef = { projectId: "app", environmentId: "local", checkoutId: "app", path: "/app", branch: "main", access: "write" };
const binding = (kind: BotBinding["kind"], model: string): BotBinding => ({ kind, instanceId: kind, model, reasoning: null, permissionPolicy: null });
const primary = binding("claude", "claude-opus-5-5");
const fallback = binding("codex", "gpt-5");
const light = binding("claude", "claude-haiku-5-5");

/** A host whose providers are up or down, and which offer the listed models, per instance id. */
function hostWith(providers: Record<string, { models: string[] } | "down">): { host: BotConversationHost; checked: string[] } {
  const checked: string[] = [];
  const base = fakeHost([], () => "ok").host;
  const host: BotConversationHost = { ...base, async catalog(kind, instanceId) {
    checked.push(instanceId);
    const entry = providers[instanceId];
    if (!entry || entry === "down") return { status: "unavailable", failure: { code: "provider", message: `${instanceId} is signed out`, retryable: true } } as never;
    return { status: "available", catalog: { kind, instanceId, capabilities: {} as never, models: entry.models.map((id) => ({ id, label: id })) as never,
      policies: [{ id: "default", label: "Default" }], authentication: "present" } };
  } };
  return { host, checked };
}

const deps = (host: BotConversationHost) => ({ host, nextId: () => "id" });

test("a bot with only a primary model keeps the plain path", async () => {
  const { host } = hostWith({ claude: { models: [] } });
  const resolved = await resolveBotRunnableBinding(deps(host), bot("ada"), ref);
  assert.deepEqual([resolved.kind, resolved.model, resolved.permissionPolicy], ["claude", "claude-opus-5-5", "default"]);
});

test("the fallback model is used when the primary provider is unavailable", async () => {
  const { host, checked } = hostWith({ claude: "down", codex: { models: ["gpt-5"] } });
  const resolved = await resolveBotRunnableBinding(deps(host), bot("ada", { kind: "global" }, { binding: primary, fallbackBinding: fallback }), ref);
  assert.deepEqual([resolved.kind, resolved.model], ["codex", "gpt-5"]);
  assert.deepEqual(checked, ["claude", "codex"]);
});

test("the fallback model is used when the primary model is no longer offered", async () => {
  const { host } = hostWith({ claude: { models: ["claude-sonnet-5-5"] }, codex: { models: ["gpt-5"] } });
  const resolved = await resolveBotRunnableBinding(deps(host), bot("ada", { kind: "global" }, { binding: primary, fallbackBinding: fallback }), ref);
  assert.equal(resolved.model, "gpt-5");
});

test("routine runs prefer the routine model, and ordinary threads ignore it", async () => {
  const { host } = hostWith({ claude: { models: ["claude-opus-5-5", "claude-haiku-5-5"] } });
  const ada = bot("ada", { kind: "global" }, { binding: primary, routineBinding: light });
  assert.equal((await resolveBotRunnableBinding(deps(host), ada, ref, "routine")).model, "claude-haiku-5-5");
  assert.equal((await resolveBotRunnableBinding(deps(host), ada, ref)).model, "claude-opus-5-5");
});

test("when every choice is unavailable the first failure is reported", async () => {
  const { host } = hostWith({ claude: "down", codex: "down" });
  await assert.rejects(resolveBotRunnableBinding(deps(host), bot("ada", { kind: "global" }, { binding: primary, fallbackBinding: fallback }), ref),
    /Ada's provider is unavailable: claude is signed out/);
});
