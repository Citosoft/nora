import assert from "node:assert/strict";
import test from "node:test";
import { applyBotRequest, isBotRequest } from "@main/bots/botRequests";
import { runtimeInfoSchema } from "@shared/remote-access/runtimeApi";
import type { AppSettings } from "@shared/appTypes";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { RoutineInput } from "@shared/types/bots/routines.types";
import type { BotDefinitionsRequest } from "@shared/types/remote-access/botDefinitions.types";
import { runtimeFixture } from "./runtimeFixture";

const ROUTE = "/v1/bots/definitions";

/** The fixture's computer with Nora's own bot storage, so revisions and scopes behave as they do there. */
function botsFixture(t: Parameters<typeof runtimeFixture>[0]) {
  const f = runtimeFixture(t);
  const audit: { action: string; outcome: string; targetId: string | null }[] = [];
  const routines: string[] = [];
  const allowance: { paused: string | null } = { paused: null };
  const record = f.options.record;
  f.options.record = (entry) => { audit.push({ action: entry.action, outcome: entry.outcome, targetId: entry.targetId }); record(entry); };
  const read = (): AppSettings => ({ personalization: f.boot.personalization }) as AppSettings;
  f.options.management = { async request(request) {
    assert.ok(isBotRequest(request));
    await applyBotRequest(request, { read, async update(change) { const next = change(read()); f.boot.personalization = next.personalization; return next; } }, {
      workspaces: () => f.boot.workspaces,
      botsPaused: () => allowance.paused,
      createRoutines: (inputs: readonly RoutineInput[]) => { routines.push(...inputs.map(({ botId, name, active }) => `${botId}: ${name}${active ? "" : " (paused)"}`)); },
      library: { list: () => [], refresh: async () => {}, write: async () => {}, remove: async () => {} }
    } as unknown as Parameters<typeof applyBotRequest>[2]);
    return f.boot;
  } };
  const provider = f.boot.providers[0];
  assert.ok(provider);
  const bot: BotDefinition = { id: "scout", name: "Scout", role: "Researcher", instructions: "Look things up.", connectorIds: [], avatar: { seed: 7 }, scope: { kind: "global" },
    binding: { kind: provider.kind, instanceId: provider.instanceId, model: "test-model", reasoning: null, permissionPolicy: null }, revision: 1 };
  const send = (request: BotDefinitionsRequest, headers?: Record<string, string>) => f.request(ROUTE, request, headers);
  const create = (value = bot) => send({ kind: "save", bot: value, previousScope: null, seedBootstrap: false });
  return { ...f, bot, audit, routines, allowance, send, create, saved: () => f.boot.personalization.bots?.global ?? [] };
}

test("another desktop's bot changes need the capability and the account that owns the computer", async (t) => {
  const plain = runtimeFixture(t);
  const capabilities = async (f: Pick<typeof plain, "request">) => runtimeInfoSchema.parse(await (await f.request("/v1/runtime/info")).json()).capabilities;
  assert.equal((await capabilities(plain)).includes("bots.definitions"), false);
  const f = botsFixture(t);
  assert.equal((await capabilities(f)).includes("bots.definitions"), true);
  const request: BotDefinitionsRequest = { kind: "save", bot: f.bot, previousScope: null, seedBootstrap: false };
  assert.equal((await f.send(request, { Authorization: "" })).status, 401);
  assert.equal((await f.send(request, { Authorization: "Bearer other.token.signature" })).status, 403);
  assert.deepEqual(f.saved(), []);
});

test("a new bot can bring its template's routines, paused, but an edited one cannot", async (t) => {
  const f = botsFixture(t);
  const initialRoutines = [{ botId: "scout", name: "Brief", instruction: "Summarise.", schedule: { kind: "daily" as const, time: "09:00" }, runIn: "chat" as const,
    workspaceId: "project", timezone: "Europe/London", active: false as const, missedPolicy: "skip" as const }];
  assert.equal((await f.send({ kind: "save", bot: f.bot, previousScope: null, seedBootstrap: false, initialRoutines })).status, 200);
  assert.deepEqual(f.routines, ["scout: Brief (paused)"]);
  assert.notEqual((await f.send({ kind: "save", bot: { ...f.bot, revision: 1 }, previousScope: f.bot.scope, seedBootstrap: false, initialRoutines })).status, 200);
  assert.equal(f.routines.length, 1);
});

test("a bot is created, changed and deleted with everything the editor sets", async (t) => {
  const f = botsFixture(t);
  assert.equal((await f.create()).status, 200);
  assert.equal((await f.create()).status, 409, "an existing bot is not replaced by a new one with its id");
  const [created] = f.saved();
  assert.ok(created);
  const edited: BotDefinition = { ...created, instructions: "Look things up twice.", capabilities: { defaultAccess: "read" } };
  const change: BotDefinitionsRequest = { kind: "save", bot: edited, previousScope: created.scope, seedBootstrap: false };
  assert.equal((await f.send(change)).status, 200);
  assert.equal(f.saved()[0]?.revision, 2);
  assert.equal(f.saved()[0]?.instructions, edited.instructions);
  assert.equal((await f.send(change)).status, 409, "a stale editor does not overwrite a newer version");
  assert.equal((await f.send({ kind: "delete", botId: "scout", scope: created.scope })).status, 200);
  assert.deepEqual(f.saved(), []);
  assert.equal((await f.send({ kind: "delete", botId: "scout", scope: created.scope })).status, 404);
  assert.deepEqual(f.audit.map(({ action, outcome, targetId }) => `${action} ${outcome} ${targetId}`), ["change-bot accepted scout", "change-bot rejected scout",
    "change-bot accepted scout", "change-bot rejected scout", "change-bot accepted scout", "change-bot rejected scout"]);
});

test("a bot must use an agent, model and permission the computer has, but an unchanged choice is kept", async (t) => {
  const f = botsFixture(t);
  assert.equal((await f.create({ ...f.bot, binding: { ...f.bot.binding, instanceId: "elsewhere" } })).status, 400);
  assert.equal((await f.create({ ...f.bot, binding: { ...f.bot.binding, model: "missing" } })).status, 400);
  assert.equal((await f.create({ ...f.bot, binding: { ...f.bot.binding, permissionPolicy: "missing" } })).status, 400);
  assert.equal((await f.create({ ...f.bot, id: "nora" })).status, 400);
  assert.equal((await f.create({ ...f.bot, scope: { kind: "workspace", workspaceId: "missing", storage: "private" } })).status, 400);
  assert.deepEqual(f.saved(), []);
  await f.create();
  const [created] = f.saved();
  assert.ok(created);
  const retired = { ...created, binding: { ...created.binding, model: "retired" } };
  f.boot.personalization.bots = { ...f.boot.personalization.bots, global: [retired] } as typeof f.boot.personalization.bots;
  assert.equal((await f.send({ kind: "save", bot: { ...retired, name: "Scout II" }, previousScope: created.scope, seedBootstrap: false })).status, 200);
  assert.equal(f.saved()[0]?.name, "Scout II");
});

test("a server whose plan has ended takes no new bots, and its own can still be edited and deleted", async (t) => {
  const f = botsFixture(t);
  await f.create();
  const [created] = f.saved();
  assert.ok(created);
  f.allowance.paused = "Bots here need Nora Plus.";
  const refused = await f.create({ ...f.bot, id: "second" });
  assert.equal(refused.status, 400);
  assert.match(await refused.text(), /Bots here need Nora Plus\./);
  const phone = await f.request("/v1/bot-settings", { id: "third", name: "Third", role: "Helper", instructions: "Help.", avatar: { seed: 1 }, scope: { kind: "global" }, revision: null });
  assert.match(await phone.text(), /Bots here need Nora Plus\./);
  assert.deepEqual(f.saved().map(({ id }) => id), ["scout"]);
  assert.equal((await f.send({ kind: "save", bot: { ...created, name: "Scout II" }, previousScope: created.scope, seedBootstrap: false })).status, 200);
  assert.equal((await f.send({ kind: "delete", botId: "scout", scope: created.scope })).status, 200);
  f.allowance.paused = null;
  assert.equal((await f.create()).status, 200, "subscribing allows new bots again");
});
