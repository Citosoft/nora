import assert from "node:assert/strict";
import test from "node:test";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import type { NoraConnectorOperations, NoraToolContext } from "@main/types/nora-tools/noraTools.types";
import { conversation } from "./fixture";
import { createConnectorAuthPrompts } from "@main/connectors/authPrompts";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createConnectorOperations, formatConnectorList } from "@main/nora-tools/operations/connectors";
import { registerConnectorTools } from "@main/nora-tools/tools/connectors";
import type { Connector, ConnectorInput } from "@shared/types/connectors/connectors.types";

const dynamic = CONNECTOR_GALLERY.find((entry) => entry.registration === "dynamic");
const needsClient = CONNECTOR_GALLERY.find((entry) => entry.registration === "client");
assert.ok(dynamic && needsClient, "the gallery offers both registration kinds");

function connector(id: string, name: string, url: string, patch: Partial<Connector> = {}): Connector {
  return { id, name, serverName: name.toLowerCase(), url, enabled: true, auth: { kind: "oauth", customClient: false, signedIn: false },
    access: { workspaces: { kind: "all" }, bots: { kind: "all" } }, status: "needs-auth", tools: [], ...patch };
}

const plain = { conversation: conversation("plain"), audience: "nora" } as const;
const signal = new AbortController().signal;
const unexpectedPrompt = { async ask(): Promise<never> { throw new Error("Unexpected prompt"); } };

function fakeService(initial: Connector[] = []) {
  let list = initial;
  const created: ConnectorInput[] = [];
  return { created, service: {
    list: () => list,
    async create(input: ConnectorInput) { created.push(input); list = [...list, connector(`id-${list.length + 1}`, input.name, input.url)]; return list; },
    async setEnabled(id: string, enabled: boolean) { list = list.map((entry) => entry.id === id ? { ...entry, enabled, status: enabled ? "connected" as const : "disabled" as const } : entry); return list; },
    async remove(id: string) { list = list.filter((entry) => entry.id !== id); return list; },
    async signIn(id: string) { list = list.map((entry) => entry.id === id ? { ...entry, status: "connected" as const } : entry); return list; },
    async refresh() { return list; }
  } };
}

test("adding a gallery service creates an OAuth connector and hides it from what is still available", async () => {
  const { service, created } = fakeService();
  const operations = createConnectorOperations({ connectors: service, connectorAuthPrompts: unexpectedPrompt });
  const added = await operations.add({ galleryId: dynamic.id });
  assert.deepEqual(created[0], { name: dynamic.name, url: dynamic.url, auth: { kind: "oauth" } });
  assert.equal(added.status, "needs-auth");
  assert.ok(!operations.list().available.some((entry) => entry.id === dynamic.id));
  await assert.rejects(operations.add({ galleryId: dynamic.id }), /already added/);
});

test("services that need the user's own OAuth app are sent to Settings, not added", async () => {
  const { service, created } = fakeService();
  await assert.rejects(createConnectorOperations({ connectors: service, connectorAuthPrompts: unexpectedPrompt }).add({ galleryId: needsClient.id }), /Settings → MCP Servers/);
  assert.equal(created.length, 0);
});

test("sign in, turning off, re-checking and removing act on the named connector", async () => {
  const { service } = fakeService([connector("a", "Alpha", "https://a.example/mcp"), connector("b", "Beta", "https://b.example/mcp")]);
  const operations = createConnectorOperations({ connectors: service, connectorAuthPrompts: unexpectedPrompt });
  assert.equal((await operations.signIn("a", plain, signal)).status, "connected");
  assert.equal((await operations.update("b", false)).enabled, false);
  assert.equal((await operations.update("b", undefined)).id, "b");
  assert.equal(await operations.remove("a"), "Alpha");
  await assert.rejects(operations.remove("a"), /no longer exists/);
  assert.deepEqual(operations.list().connectors.map((entry) => entry.id), ["b"]);
});

test("a server without automatic registration yields guidance instead of a retry loop", async () => {
  const { service } = fakeService([connector("a", "Alpha", "https://a.example/mcp")]);
  service.signIn = async () => { throw new Error("Sign-in to Alpha did not complete: Incompatible auth server: does not support dynamic client registration"); };
  await assert.rejects(createConnectorOperations({ connectors: service, connectorAuthPrompts: unexpectedPrompt }).signIn("a", plain, signal), /Settings → MCP Servers[\s\S]*remove_connector \(id a\)/);
  service.signIn = async () => { throw new Error("The sign-in timed out."); };
  await assert.rejects(createConnectorOperations({ connectors: service, connectorAuthPrompts: unexpectedPrompt }).signIn("a", plain, signal), /timed out/);
});

test("the connector list names what is added and what could be", () => {
  const { service } = fakeService([connector("a", "Alpha", "https://a.example/mcp", { message: "Sign in required" })]);
  const text = formatConnectorList(createConnectorOperations({ connectors: service, connectorAuthPrompts: unexpectedPrompt }).list());
  assert.match(text, /Alpha \(id a; needs-auth; 0 tools; Sign in required\)/);
  assert.match(text, new RegExp(`${dynamic.name} \\[${dynamic.id}\\]`));
  assert.match(text, /Needs your own OAuth app/);
});

async function connectorClient(t: test.TestContext, connectors: NoraConnectorOperations, context: NoraToolContext, lifetime: AbortSignal) {
  const server = new McpServer({ name: "nora", version: "1" });
  const client = new Client({ name: "chat", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  registerConnectorTools(server, context, { connectors }, lifetime);
  await server.connect(a);
  await client.connect(b);
  t.after(async () => { await client.close(); await server.close(); });
  return client;
}

test("chat sign-in through MCP shows the Vercel card and waits for the user's decision", async (t) => {
  const vercel = CONNECTOR_GALLERY.find(entry => entry.id === "vercel");
  assert.ok(vercel);
  const id = "00000000-0000-4000-8000-000000000001";
  const { service } = fakeService([connector(id, "Vercel", vercel.url)]);
  const signIn = t.mock.method(service, "signIn");
  const prompts = createConnectorAuthPrompts({ nextId: () => "prompt", now: () => new Date().toISOString(), timeoutMs: 5000, onChanged() {} });
  const connectors = createConnectorOperations({ connectors: service, connectorAuthPrompts: prompts });
  const controller = new AbortController();
  const context = { ...plain, conversation: conversation("task", { parentId: "chat" }), chat: conversation("chat") };
  const client = await connectorClient(t, connectors, context, controller.signal);
  t.after(() => controller.abort());
  const request = () => client.callTool({ name: "sign_in_connector", arguments: { id } });
  const declined = request();
  await new Promise<void>(resolve => setImmediate(resolve));
  const [card] = prompts.pending();
  assert.ok(card);
  assert.deepEqual(card.conversationIds, ["task", "chat"]);
  assert.deepEqual(card.logo, vercel.logo);
  assert.equal(card.connectorId, id);
  assert.equal(signIn.mock.callCount(), 0);
  prompts.settle(card.id, { kind: "declined" });
  assert.equal((await declined).isError, true);
  assert.equal(signIn.mock.callCount(), 0);

  const accepted = request();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(prompts.pending().length, 1);
  assert.equal(signIn.mock.callCount(), 0);
  await service.signIn(id);
  prompts.signedIn(id);
  assert.deepEqual((await accepted).content, [{ type: "text", text: "Vercel is connected with 0 tools." }]);
  assert.equal(signIn.mock.callCount(), 1);
  assert.deepEqual(prompts.pending(), []);

  const stopped = request();
  await new Promise<void>(resolve => setImmediate(resolve));
  controller.abort();
  assert.equal((await stopped).isError, true);
  assert.deepEqual(prompts.pending(), []);
  assert.equal(signIn.mock.callCount(), 1);
});

test("only removing a connector is destructive", async (t) => {
  const connectors = createConnectorOperations({ connectors: fakeService().service, connectorAuthPrompts: unexpectedPrompt });
  const client = await connectorClient(t, connectors, plain, signal);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ["add_connector", "list_connectors", "remove_connector", "sign_in_connector", "update_connector"]);
  for (const { name, annotations } of tools) {
    assert.equal(annotations?.openWorldHint, false, `${name} must not be open-world, or the runtime asks again`);
    assert.equal(annotations?.destructiveHint === true, name === "remove_connector", `${name} destructive hint`);
  }
});
