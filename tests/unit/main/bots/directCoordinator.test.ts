import assert from "node:assert/strict";
import test from "node:test";
import { DirectCoordinator } from "@main/bots/direct/coordinator";
import { resolveNoraBinding } from "@main/bots/direct/binding";
import { nativeCapabilities } from "@main/execution/providerCapabilities";
import type { Personalization } from "@shared/types/personalization/roles.types";
import { resolveDirectRoute, taskTitle } from "@main/bots/direct/routing";
import { parseDirectRoute } from "@main/bots/direct/router";
import { directPrompt } from "@main/bots/direct/prompt";
import type { ConversationRun, ProviderBinding, TimelineItem, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import { NORA_CHAT } from "@shared/bots/noraChat";
import type { DirectDescriptor } from "@shared/types/bots/bots.types";
import type { ProviderUpdate } from "@main/types/execution/provider.types";
import type { DirectRouter } from "@main/types/bots/chats.types";
import { bot } from "../../shared/bots/fixtures";
import { conversation } from "../nora-tools/fixture";
import { fakeHost } from "./fakeHost";

const ada = bot("ada");
const ref = (projectId: string): WorkspaceRef => ({ projectId, environmentId: "local", checkoutId: projectId, path: `/${projectId}`, branch: "main", access: "read" });
const workspaces = [{ id: "app", name: "App", workspace: ref("app") }, { id: "site", name: "Site", workspace: ref("site") }];
const direct: DirectDescriptor = { botId: "ada", name: "Ada", role: ada.role, avatar: ada.avatar, scope: { kind: "global" }, workspaceId: "app", retiredAt: null };
const message = (id: string, text: string, extra: Partial<Extract<TimelineItem, { kind: "message" }>> = {}): TimelineItem =>
  ({ kind: "message", id, runId: "r", createdAt: "2026-11-13T00:00:00.000Z", role: "user", text, complete: true, ...extra });

const noraProvider: ProviderBinding = { kind: "claude", instanceId: "claude", model: "opus", reasoning: null, permissionPolicy: "default" };

async function runChat(instruction: string, route: DirectRouter, setup?: (fake: ReturnType<typeof fakeHost>) => void, interruptAfterMs?: number, workspaceId?: string,
  descriptor: DirectDescriptor = direct, selected: ProviderBinding | null = noraProvider, permission?: NonNullable<Personalization["noraChatPermissions"]>[number]) {
  const fake = fakeHost([ada], () => instruction.includes("think forever") ? null
    : instruction.includes("while signed out") ? new Error("Sign in to Claude", { cause: "authentication" }) : `done: ${instruction}`);
  const chat = conversation("dm", { title: descriptor.name, provider: { kind: "nora", instanceId: "direct", model: "direct", reasoning: null, permissionPolicy: "direct" }, direct: descriptor });
  fake.add(chat);
  setup?.(fake);
  let sequence = 0;
  const account = selected ?? noraProvider;
  const coordinator = new DirectCoordinator({ host: fake.host, nextId: () => `id${++sequence}`, now: () => "2026-11-13T00:00:00.000Z",
    bot: (workspaceId, botId) => botId === "ada" && workspaceId !== "hidden" ? ada : null, workspaces: () => workspaces, route,
    noraBinding: (workspace, previous) => resolveNoraBinding({
      settings: { noraChatModel: selected ?? undefined, noraChatPermissions: permission ? [permission] : [], threadModel: noraProvider },
      providers: [{ kind: account.kind, instanceId: account.instanceId, label: "Test", reportsMcp: false }], subagentModel: null,
      async catalog(kind, instanceId) {
        return { status: "available", catalog: { kind, instanceId, authentication: "present", capabilities: nativeCapabilities,
          models: [{ id: account.model, name: account.model, description: "", reasoningEfforts: [], defaultReasoningEffort: null }],
          policies: [{ id: "default", label: "Ask" }, { id: "auto", label: "Automatic" }] } };
      }
    }, workspace, previous) });
  const updates: ProviderUpdate[] = [];
  const run = { id: "run", conversationId: "dm", instruction, state: "starting", attemptId: "a", ...(workspaceId ? { workspaceId } : {}) } as ConversationRun;
  const execution = { snapshot: { conversation: chat, runs: [run], items: [], requests: [] } as never, run };
  const started = coordinator.start(execution, (update) => { updates.push(update); });
  if (interruptAfterMs !== undefined) setTimeout(() => void coordinator.interrupt(execution), interruptAfterMs);
  await started;
  const items = updates.flatMap((update) => update.kind === "item" ? [update.item] : []);
  const replies = items.flatMap((item) => item.kind === "message" ? [[item.author?.name, item.text, item.workThreadId]] : []);
  const milestones = items.filter((item) => item.kind === "milestone");
  const finished = updates.find((update) => update.kind === "finished");
  const threads = [...fake.conversations.values()].filter((entry) => entry.parentId === "dm");
  return { fake, replies, milestones, threads, status: finished?.kind === "finished" ? finished.status : null, failure: finished?.kind === "finished" ? finished.failure : null };
}

test("a new task starts a write-enabled work thread in the routed workspace and links the reply to it", async () => {
  const result = await runChat("Fix the footer on the site", async () => ({ kind: "new", workspaceId: "site", title: "Footer fix", done: null }));
  assert.equal(result.threads.length, 1);
  const [thread] = result.threads;
  assert.deepEqual([thread.title, thread.workspace.projectId, thread.workspace.access, thread.bot?.botId], ["Footer fix", "site", "write", "ada"]);
  assert.deepEqual(result.replies, [["Ada", "done: Fix the footer on the site", thread.id]]);
  assert.equal(result.status, "completed");
});

const noraDirect: DirectDescriptor = { botId: NORA_CHAT.id, name: NORA_CHAT.name, role: NORA_CHAT.role, avatar: NORA_CHAT.avatar, scope: { kind: "global" }, workspaceId: "app", retiredAt: null };

const automatic = { kind: noraProvider.kind, instanceId: noraProvider.instanceId, policyId: "auto" };

test("Nora applies a supported approval mode to the inherited model without affecting another bot", async () => {
  const route: DirectRouter = async () => ({ kind: "new", workspaceId: "app", title: "Check", done: null });
  const start = async (descriptor: DirectDescriptor, permission: typeof automatic) =>
    (await runChat("Check", route, undefined, undefined, undefined, descriptor, null, permission)).threads[0].provider.permissionPolicy;
  assert.equal(await start(noraDirect, automatic), "auto");
  assert.equal(await start(noraDirect, { ...automatic, instanceId: "other" }), "default");
  assert.equal(await start(noraDirect, { ...automatic, kind: "codex" }), "default");
  assert.equal(await start(noraDirect, { ...automatic, policyId: "removed" }), "default");
  assert.equal(await start(direct, automatic), "default");
});

test("Nora changes and resets approval mode on the next submit without changing other model controls", async () => {
  for (const policyId of ["auto", null]) {
    const previous = { ...noraProvider, permissionPolicy: policyId ? "default" : "auto", reasoning: "high" };
    const result = await runChat("Continue", async () => ({ kind: "continue", threadId: "task" }), fake => {
      fake.add(conversation("task", { parentId: "dm", workspace: ref("app"), provider: previous }));
    }, undefined, undefined, noraDirect, null, { ...automatic, policyId });
    const submit = result.fake.commands.find(command => command.kind === "submit");
    assert.deepEqual(submit?.providerChange, { expected: previous, next: { ...previous, permissionPolicy: policyId ?? "default" } });
  }
});

test("consecutive Nora switches use the latest selection on each follow-up in the same task", async () => {
  let previous: ProviderBinding = { ...noraProvider, kind: "codex", instanceId: "local", model: "gpt-6.3-astra" };
  const sonnet: ProviderBinding = { ...noraProvider, instanceId: "local", model: "sonnet" };
  const cursor: ProviderBinding = { ...sonnet, kind: "cursor", model: "default[]" };
  for (const selected of [sonnet, cursor]) {
    const result = await runChat("Continue", async () => ({ kind: "continue", threadId: "task" }), (fake) => {
      fake.add(conversation("task", { parentId: "dm", workspace: ref("app"), provider: previous }));
    }, undefined, undefined, noraDirect, selected);
    const submit = result.fake.commands.find(command => command.kind === "submit");
    assert.equal(submit?.conversationId, "task");
    assert.deepEqual(submit?.providerChange, { expected: previous, next: selected });
    assert.equal(result.threads.length, 1);
    previous = submit.providerChange.next;
  }
});

test("Nora keeps the same account's permissions and avoids unnecessary handoffs", async () => {
  for (const model of ["sonnet", "opus"]) {
    const previous = { ...noraProvider, model, permissionPolicy: "restricted" };
    const result = await runChat("Continue", async () => ({ kind: "continue", threadId: "task" }), (fake) => {
      fake.add(conversation("task", { parentId: "dm", workspace: ref("app"), provider: previous }));
    }, undefined, undefined, noraDirect);
    const submit = result.fake.commands.find(command => command.kind === "submit");
    assert.ok(submit);
    assert.deepEqual(submit.providerChange, model === "opus" ? undefined : { expected: previous, next: { ...previous, model: "opus" } });
  }
});

test("Nora leaves existing tasks alone without an explicit chat model", async () => {
  const result = await runChat("Continue", async () => ({ kind: "continue", threadId: "task" }), (fake) => {
    fake.add(conversation("task", { parentId: "dm", workspace: ref("app") }));
  }, undefined, undefined, noraDirect, null);
  const submit = result.fake.commands.find(command => command.kind === "submit");
  assert.ok(submit);
  assert.equal(submit.providerChange, undefined);
});

test("Nora's chat starts ordinary Nora work threads on its chat model, in any workspace, and replies as Nora", async () => {
  const result = await runChat("Tidy the site styles", async () => ({ kind: "new", workspaceId: "site", title: "Style tidy", done: null }), undefined, undefined, undefined, noraDirect);
  assert.equal(result.threads.length, 1);
  const [thread] = result.threads;
  assert.deepEqual([thread.title, thread.workspace.projectId, thread.workspace.access, thread.bot], ["Style tidy", "site", "write", undefined]);
  assert.deepEqual(thread.provider, noraProvider);
  assert.deepEqual(result.replies, [["Nora", "done: Tidy the site styles", thread.id]]);
});

test("a new task carries the router's done criteria on its thread and in its first prompt", async () => {
  const result = await runChat("Fix the footer on the site", async () => ({ kind: "new", workspaceId: "site", title: "Footer fix", done: "Every footer link opens its page" }));
  const create = result.fake.commands.find((command) => command.kind === "create");
  assert.equal(create?.kind === "create" ? create.done : null, "Every footer link opens its page");
  const submit = result.fake.commands.find((command) => command.kind === "submit");
  assert.match(submit?.kind === "submit" ? submit.instruction : "", /Done means: Every footer link opens its page/);
});

test("a follow-up continues its open work thread instead of starting another", async () => {
  const result = await runChat("And the header?", async () => ({ kind: "continue", threadId: "task" }), (fake) => {
    fake.add(conversation("task", { parentId: "dm", workspace: { ...ref("app"), access: "write" }, bot: undefined }));
  });
  assert.equal(result.threads.length, 1);
  assert.equal(result.replies[0]?.[2], "task");
});

test("the chat never continues a branch the user started, and its work thread shows the user's own words", async () => {
  const result = await runChat("Ship it", async () => ({ kind: "continue", threadId: "side" }), (fake) => {
    fake.add(conversation("side", { parentId: "dm", workspace: { ...ref("app"), access: "write" }, chatBranch: { from: null } }));
  });
  const task = result.threads.find((entry) => entry.id !== "side");
  assert.ok(task);
  assert.equal(result.replies[0]?.[2], task.id);
  const submit = result.fake.commands.find((command) => command.kind === "submit");
  assert.equal(submit?.kind === "submit" ? submit.chatText : null, "Ship it");
});

test("without a usable route, the latest open task in the working workspace continues, otherwise a new one starts there", () => {
  const threads = [{ id: "old", title: "Old", workspaceId: "app", workspaceName: "App", updatedAt: "2026-11-01" },
    { id: "new", title: "New", workspaceId: "app", workspaceName: "App", updatedAt: "2026-11-02" },
    { id: "away", title: "Away", workspaceId: "site", workspaceName: "Site", updatedAt: "2026-11-03" }];
  const base = { message: "Ship it", threads, workspaces, defaultWorkspaceId: "app" };
  assert.deepEqual(resolveDirectRoute({ ...base, route: null }), { kind: "continue", threadId: "new" });
  assert.deepEqual(resolveDirectRoute({ ...base, route: { kind: "continue", threadId: "gone" } }), { kind: "continue", threadId: "new" });
  assert.deepEqual(resolveDirectRoute({ ...base, route: { kind: "new", workspaceId: "nowhere", title: "x", done: null } }), { kind: "continue", threadId: "new" });
  assert.deepEqual(resolveDirectRoute({ ...base, threads: [], route: null }), { kind: "new", workspaceId: "app", title: "Ship it", done: null });
  assert.deepEqual(resolveDirectRoute({ ...base, route: { kind: "new", workspaceId: "site", title: " ", done: "Shipped" } }), { kind: "new", workspaceId: "site", title: "Ship it", done: "Shipped" });
  assert.equal(taskTitle("x".repeat(80)).length, 60);
});

test("the router's answer is parsed leniently and anything else means no opinion", () => {
  assert.deepEqual(parseDirectRoute('Sure: {"continue":"t1"}'), { kind: "continue", threadId: "t1" });
  assert.deepEqual(parseDirectRoute('{"new":"site","title":"Footer"}'), { kind: "new", workspaceId: "site", title: "Footer", done: null });
  assert.deepEqual(parseDirectRoute('{"new":"site","title":"Footer","done":" Links work "}'), { kind: "new", workspaceId: "site", title: "Footer", done: "Links work" });
  assert.equal(parseDirectRoute("none"), null);
  assert.equal(parseDirectRoute('{"maybe":1}'), null);
});

test("a new task sees the chat so far; a continuing one only what is new since it replied", () => {
  const items = [message("1", "Hi Ada"), message("2", "Hello!", { role: "assistant", workThreadId: "task", author: { kind: "bot", botId: "ada", name: "Ada", avatar: ada.avatar } }),
    message("3", "Now the header")];
  const fresh = directPrompt(direct, items, "other", "App");
  assert.match(fresh, /taking on in App/);
  assert.match(fresh, /\[User\]: Hi Ada/);
  const continuing = directPrompt(direct, items, "task", "App");
  for (const prompt of [fresh, continuing]) assert.match(prompt, /interactive question tool.*in this chat/);
  assert.doesNotMatch(continuing, /Hi Ada/);
  assert.doesNotMatch(directPrompt(direct, items, "task", "App", "Header fixed"), /Done means/, "a continuing thread already has its criteria");
  assert.match(continuing, /\[User\]: Now the header/);
});

test("a new task's opening transcript keeps only the recent end of a long chat", () => {
  const items = Array.from({ length: 40 }, (_, index) => message(String(index), `msg-${index}-${"x".repeat(200)}`));
  const fresh = directPrompt(direct, items, "other", "App");
  assert.match(fresh, /earlier messages omitted; call chat_history/);
  assert.doesNotMatch(fresh, /msg-0-/);
  assert.match(fresh, /msg-39-/);
});

test("a router failure falls back to the working workspace, and Stop interrupts the work thread", async () => {
  const fallback = await runChat("Hello", async () => { throw new Error("no AI configured"); });
  assert.equal(fallback.threads[0]?.workspace.projectId, "app");
  const stopped = await runChat("think forever", async () => null, undefined, 5);
  assert.equal(stopped.status, "interrupted");
  assert.ok(stopped.fake.commands.some((command) => command.kind === "interrupt"));
});

test("a run pinned to a workspace works there, whatever the chat's working workspace or the router says", async () => {
  const result = await runChat("Routine: tidy the board", async () => ({ kind: "new", workspaceId: "app", title: "Board", done: null }), (fake) => {
    fake.add(conversation("task", { parentId: "dm", workspace: { ...ref("app"), access: "write" }, bot: undefined }));
  }, undefined, "site");
  const created = result.threads.filter((thread) => thread.id !== "task");
  assert.deepEqual(created.map((thread) => thread.workspace.projectId), ["site"]);
  assert.equal(result.replies[0]?.[2], created[0]?.id);
});

test("a run pinned to a workspace the bot is not available in does not run elsewhere", async () => {
  const result = await runChat("Routine", async () => null, undefined, undefined, "hidden");
  assert.equal(result.threads.length, 0);
  assert.equal(result.status, "completed");
});

test("a signed-out provider fails the chat so it can offer sign-in, instead of posting a notice", async () => {
  const result = await runChat("Hello while signed out", async () => ({ kind: "new", workspaceId: "app", title: "Hello", done: null }));
  assert.deepEqual([result.status, result.failure?.code], ["failed", "authentication"]);
  assert.deepEqual([result.replies, result.milestones], [[], []]);
});
