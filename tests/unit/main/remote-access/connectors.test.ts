import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { createConnectorAuthPrompts } from "@main/connectors/authPrompts";
import { createConnectorService } from "@main/connectors/service";
import { createRemoteConnectors } from "@main/remote-access/connectors/service";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import { remoteConnectorsResponseSchema } from "@shared/remote-access/connectors";
import { runtimeInfoSchema, RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { RemoteConnectorsRequest } from "@shared/types/remote-access/connectors.types";
import { startFakeMcpServer } from "../connectors/fakeMcpServer";
import { storeFixture, until } from "../connectors/fixture";
import { runtimeFixture } from "./runtimeFixture";

const ROUTE = RUNTIME_ROUTES.connectors;
const mailDraft = { from: "me@example.com", to: "sam@example.com", subject: "Friday", body: "See you then." };

/** A computer with one connector that still needs its sign-in, reached through the real route. */
async function setup(t: TestContext) {
  const upstream = await startFakeMcpServer({ auth: "oauth" });
  t.after(() => upstream.close());
  const prompts = createConnectorAuthPrompts({ nextId: randomUUID, now: () => new Date().toISOString(), timeoutMs: 60_000, onChanged() {} });
  const openedHere: string[] = [];
  const service = createConnectorService({ store: storeFixture(t).store, onChanged() {}, nextId: randomUUID, callbackPort: 0, authPrompts: prompts,
    openExternal: async (url) => { openedHere.push(url); } });
  t.after(() => service.close());
  const [created] = await service.create({ name: "Calendar", url: upstream.url, auth: { kind: "oauth" } });
  assert.ok(created);
  await until(() => service.list()[0]?.status === "needs-auth", "needs-auth");
  const remote = createRemoteConnectors({ connectors: service, prompts });
  t.after(() => remote.close());
  const f = runtimeFixture(t);
  f.options.connectors = remote;
  const ask = async (request: RemoteConnectorsRequest) => {
    const response = await f.request(ROUTE, request);
    assert.equal(response.status, 200);
    return remoteConnectorsResponseSchema.parse(await response.json());
  };
  const refusal = async (request: RemoteConnectorsRequest): Promise<[number, string]> => {
    const response = await f.request(ROUTE, request);
    return [response.status, (await response.json()).error.message];
  };
  const signInPage = async (): Promise<string> => {
    await ask({ kind: "sign-in", connectorId: created.id });
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const state = (await ask({ kind: "list" })).signIns[0]?.state;
      if (state?.status === "waiting") return state.url;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error("The sign-in page was not offered.");
  };
  /** Where a phone's browser ends up: an address on the computer that the phone cannot open. */
  const finalAddress = async (page: string): Promise<string> => (await fetch(page, { redirect: "manual" })).headers.get("location") ?? "";
  return { ...f, prompts, service, ask, refusal, signInPage, finalAddress, openedHere, id: created.id };
}

test("connector requests need the capability and the account that owns the computer", async (t) => {
  const plain = runtimeFixture(t);
  const capabilities = async (f: Pick<typeof plain, "request">) => runtimeInfoSchema.parse(await (await f.request("/v1/runtime/info")).json()).capabilities;
  assert.equal((await capabilities(plain)).includes("connectors.manage"), false);
  assert.equal((await plain.request(ROUTE, { kind: "list" })).status, 503);
  const f = await setup(t);
  assert.equal((await capabilities(f)).includes("connectors.manage"), true);
  assert.equal((await f.request(ROUTE, { kind: "list" }, { Authorization: "Bearer other.token.signature" })).status, 403);
  assert.deepEqual((await f.ask({ kind: "list" })).connectors.map(({ id, status, canSignIn }) => ({ id, status, canSignIn })), [{ id: f.id, status: "needs-auth", canSignIn: true }]);
});

test("a phone signs a connector in by bringing back the address its browser ended on", async (t) => {
  const f = await setup(t);
  const waiting = f.prompts.ask({ conversationIds: ["thread", "chat"], connectorId: f.id, connectorName: "Calendar", serverName: "calendar" }, new AbortController().signal);
  const address = await f.finalAddress(await f.signInPage());
  assert.match(address, /^http:\/\/127\.0\.0\.1:\d+\/callback\?/);
  assert.equal((await f.ask({ kind: "finish-sign-in", connectorId: f.id, callbackUrl: address })).signIns[0]?.state.status, "checking");
  assert.deepEqual(await waiting, { kind: "signed-in" }, "the tool call that was waiting goes on");
  await until(() => f.service.list()[0]?.status === "connected", "connected");
  await new Promise(setImmediate);
  const after = await f.ask({ kind: "list" });
  assert.deepEqual([after.signIns, after.prompts, after.connectors[0]?.status], [[], [], "connected"]);
  assert.deepEqual(f.openedHere, [], "no browser opened on the computer");
  const code = new URL(address).searchParams.get("code") ?? "";
  assert.ok(code && !JSON.stringify(f.audit).includes(code), "the one-time code is not noted");
  assert.deepEqual((await f.ask({ kind: "sign-in", connectorId: f.id })).signIns, [], "a working sign-in is not thrown away");
});

test("an address from another sign-in is refused and the right one still works", async (t) => {
  const f = await setup(t);
  const address = await f.finalAddress(await f.signInPage());
  const foreign = new URL(address);
  foreign.searchParams.set("state", "someone-elses");
  const elsewhere = address.replace("127.0.0.1", "evil.example");
  for (const callbackUrl of [foreign.href, elsewhere, "not an address"]) {
    const [status, message] = await f.refusal({ kind: "finish-sign-in", connectorId: f.id, callbackUrl });
    assert.equal(status, 400);
    assert.match(message, /not from this sign-in/);
  }
  assert.equal((await f.ask({ kind: "finish-sign-in", connectorId: f.id, callbackUrl: address })).signIns[0]?.state.status, "checking");
  await until(() => f.service.list()[0]?.status === "connected", "connected");
});

test("a declined or cancelled sign-in says so, and can be started again", async (t) => {
  const f = await setup(t);
  const declined = new URL(await f.finalAddress(await f.signInPage()));
  declined.searchParams.delete("code");
  declined.searchParams.set("error", "access_denied");
  await f.ask({ kind: "finish-sign-in", connectorId: f.id, callbackUrl: declined.href });
  await until(() => /access_denied/.test(f.service.list()[0]?.message ?? ""), "failure");
  await new Promise(setImmediate);
  const failed = (await f.ask({ kind: "list" })).signIns[0]?.state;
  assert.ok(failed?.status === "failed" && /access_denied/.test(failed.message));
  const page = await f.signInPage();
  assert.deepEqual((await f.ask({ kind: "cancel-sign-in", connectorId: f.id })).signIns, []);
  const [status] = await f.refusal({ kind: "finish-sign-in", connectorId: f.id, callbackUrl: await f.finalAddress(page) });
  assert.equal(status, 409);
});

test("an email is sent only on approval of a draft that is still waiting", async (t) => {
  const f = await setup(t);
  const draft = { conversationIds: ["thread", "chat"], connectorId: f.id, connectorName: "Mail", serverName: "mail", mailDraft };
  const approved = f.prompts.ask(draft, new AbortController().signal);
  const [prompt] = (await f.ask({ kind: "list" })).prompts;
  assert.deepEqual(prompt?.mailDraft, mailDraft);
  assert.ok(prompt);
  assert.deepEqual((await f.ask({ kind: "answer", answer: { kind: "send-email", promptId: prompt.id } })).prompts, []);
  assert.deepEqual(await approved, { kind: "send-email" });
  assert.match((await f.refusal({ kind: "answer", answer: { kind: "send-email", promptId: prompt.id } }))[1], /no longer waiting/);
  const declined = f.prompts.ask(draft, new AbortController().signal);
  const [second] = f.prompts.pending();
  assert.ok(second);
  await f.ask({ kind: "answer", answer: { kind: "decline", promptId: second.id } });
  assert.deepEqual(await declined, { kind: "declined" });
  assert.deepEqual(f.audit.map(({ action, outcome }) => [action, outcome]), [["answer-connector", "accepted"], ["answer-connector", "rejected"], ["answer-connector", "accepted"]]);
  assert.ok(!JSON.stringify(f.audit).includes(mailDraft.to));
});

test("services that need mail details or an OAuth app are left to the computer", async (t) => {
  const f = await setup(t);
  const [status, message] = await f.refusal({ kind: "connect", galleryId: "imap-not-real" });
  assert.equal(status, 404);
  assert.match(message, /does not know/);
  const local = CONNECTOR_GALLERY.find((entry) => entry.registration === "local");
  assert.ok(local);
  assert.match((await f.refusal({ kind: "connect", galleryId: local.id }))[1], /Nora on the computer/);
  assert.equal(f.service.list().length, 1);
});
