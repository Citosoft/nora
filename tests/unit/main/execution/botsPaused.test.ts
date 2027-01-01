import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { startsBotWork } from "@main/execution/botWork";
import { ExecutionHost } from "@main/execution/host";
import { ProviderRegistry } from "@main/execution/providerRegistry";
import type { Conversation, ConversationCommand } from "@shared/types/conversation/contracts.types";
import { bot } from "../../shared/bots/fixtures";
import { fixture, provider, workspaceAuthority } from "./fixture";
import { ProviderDouble } from "./providerDouble";

const PAUSED = "Bots are paused.";
type Create = Extract<ConversationCommand, { kind: "create" }>;
const create = (id: string, extra: Partial<Create> = {}): Create => ({ kind: "create", commandId: `create-${id}`, conversationId: id, title: "Hi", parentId: null, provider,
  workspace: { environmentId: "local", projectId: "project", checkoutId: "c", path: "/test/c", branch: "main", access: "write" }, ...extra });
const submit = (id: string, run: string): ConversationCommand => ({ kind: "submit", commandId: `submit-${run}`, conversationId: id, runId: run, instruction: "Work" });

async function withPausableHost(t: TestContext, run: (host: ExecutionHost, state: { paused: string | null }) => Promise<void>): Promise<void> {
  const f = fixture(t);
  const providers = new ProviderRegistry(); providers.register(new ProviderDouble());
  const state: { paused: string | null } = { paused: null };
  const host = new ExecutionHost({ store: f.store, providers, workspaces: workspaceAuthority, owner: { id: randomUUID(), processId: process.pid },
    isProcessAlive: () => true, now: () => "2026-12-31T10:00:00.000Z", nextId: randomUUID, onFailure: () => undefined,
    botForWorkspace: (_workspaceId, botId) => botId === "ada" ? bot("ada") : null, botsPaused: () => state.paused });
  host.start();
  try { await run(host, state); } finally { await host.shutdown(); }
}

test("paused bots refuse work however it arrives, and ordinary threads carry on", (t) => withPausableHost(t, async (host, state) => {
  await host.execute(create("ada-thread", { botId: "ada" }));
  state.paused = PAUSED;
  const refused = { code: "invalid", message: PAUSED };
  await assert.rejects(host.execute(submit("ada-thread", "run-1")), refused, "a message, or another agent asking the bot");
  await assert.rejects(host.execute(create("ada-worker", { botId: "ada", initialInstruction: { runId: "run-2", instruction: "Work" } })), refused, "delegated work that starts at once");
  await host.execute({ kind: "rename", commandId: "rename", conversationId: "ada-thread", title: "Kept" });
  await host.execute(create("plain"));
  await host.execute(submit("plain", "run-3"));
  state.paused = null;
  await host.execute(submit("ada-thread", "run-4"));
}));

test("a retried message that was accepted before the pause is still answered", (t) => withPausableHost(t, async (host, state) => {
  await host.execute(create("ada-thread", { botId: "ada" }));
  const first = await host.execute(submit("ada-thread", "run-1"));
  state.paused = PAUSED;
  assert.deepEqual(await host.execute(submit("ada-thread", "run-1")), first);
}));

test("direct and group chats with bots count as bot work, and Nora's own chat does not", () => {
  const direct = (botId: string): Pick<Conversation, "direct"> => ({ direct: { botId, name: botId, role: "", avatar: { seed: 0 }, scope: { kind: "global" }, workspaceId: "project", retiredAt: null } });
  const work = (conversation: Pick<Conversation, "direct">, command = submit("chat", "run")) => startsBotWork(command, () => conversation);
  assert.equal(work(direct("ada")), true);
  assert.equal(work(direct("nora")), false);
  assert.equal(work({}), false);
  assert.equal(work(direct("ada"), { kind: "continue-queue", commandId: "queue", conversationId: "chat" }), true);
  assert.equal(work(direct("ada"), { kind: "interrupt", commandId: "stop", conversationId: "chat", runId: "run" }), false, "stopping stays possible");
});
