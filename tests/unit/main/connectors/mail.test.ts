import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import nodemailer, { type SendMailOptions } from "nodemailer";
import { simpleParser } from "mailparser";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createConnectorAuthPrompts } from "@main/connectors/authPrompts";
import { registerConnectorAuthPromptIpc } from "@main/ipc/registerConnectorAuthPromptIpc";
import type { ConnectorAuthPromptIpcDeps } from "@main/types/connectors/authPromptIpc.types";
import { FixtureSubscriber } from "../execution/gatewayFixture";
import { mailReply } from "@main/connectors/mail/gateway";
import { createConnectorService } from "@main/connectors/service";
import { CONNECTOR_ACCESS_ALL } from "@shared/connectors/access";
import { MAIL_URLS } from "@shared/connectors/mail";
import { connectorInputSchema } from "@shared/connectors/contracts";
import { mailSource } from "@shared/focus/mail";
import { storeFixture, until } from "./fixture";

const id = "00000000-0000-4000-8000-000000000001";
const context = { subject: { workspaceId: "one", botId: null }, caller: { kind: "home-mail" as const } };
const imap = { id, name: "Private", url: MAIL_URLS.imap, serverName: "private", enabled: true,
  auth: { kind: "imap" as const, host: "imap.example.org", port: 993, user: "jo" }, access: CONNECTOR_ACCESS_ALL };

test("local auth cannot be paired with a remote URL or an unrelated mail provider", () => {
  const auth = { ...imap.auth, password: "fixture" };
  for (const url of [MAIL_URLS.apple, MAIL_URLS.microsoft, "https://example.org/mcp"]) {
    assert.equal(connectorInputSchema.safeParse({ name: "Mail", url, auth }).success, false);
  }
});

test("stored inboxes list one read-only tool without exposing passwords or connecting at startup", async (t) => {
  const { store, path, reopen } = storeFixture(t);
  store.add(imap, { imapPassword: "fixture-password" });
  assert.doesNotMatch(readFileSync(path, "utf8"), /fixture-password/);
  assert.equal(reopen().secrets(id).imapPassword, "fixture-password");
  const service = createConnectorService({ store: reopen(), onChanged() {}, nextId: () => id,
    openExternal: async () => assert.fail(), fetch: async () => assert.fail() });
  t.after(() => service.close());
  await until(() => service.list()[0].status !== "checking", "local mail discovery");
  const [connector] = service.tools.available(context.subject);
  assert.doesNotMatch(JSON.stringify(connector), /fixture-password|imap.example.org/);
  assert.deepEqual(mailSource(connector, {}), { selected: false, kind: "list", tool: "list_inbox_emails", args: { limit: 30 } });
  await assert.rejects(service.tools.call(id, "send_email", {}, context), /list_inbox_emails/);
  await assert.rejects(service.tools.call(id, "list_inbox_emails", { limit: 31 }, context), /limit/);
  const reply = await mailReply("POST", { batch: true, messages: [
    { method: "initialize", id: 1 }, { method: "tools/list", id: 2 }, { method: "tools/call", id: 3, params: { name: "delete" } }
  ] }, store, imap, AbortSignal.timeout(500));
  assert.ok(Array.isArray(reply.body));
  assert.match(JSON.stringify(reply.body[1]), /list_inbox_emails/);
  assert.match(JSON.stringify(reply.body[2]), /isError/);
  await service.setEnabled(id, false);
  await assert.rejects(service.tools.call(id, "list_inbox_emails", {}, context), /not available/);
});

test("Microsoft requires sign-in and clears its isolated cache on sign-out", async (t) => {
  const { store, path } = storeFixture(t);
  const service = createConnectorService({ store, onChanged() {}, nextId: () => id,
    openExternal: async () => assert.fail(), fetch: async () => assert.fail() });
  t.after(() => service.close());
  await service.create({ name: "Outlook", url: MAIL_URLS.microsoft, auth: { kind: "microsoft", account: "work" } });
  await until(() => service.list()[0].status === "needs-auth", "Microsoft sign-in");
  await assert.rejects(service.tools.call(id, "list_inbox_emails", {}, context), /Sign in/);
  store.updateSecrets(id, { microsoftCache: { ".token-cache.json": "fake-cache" } });
  assert.doesNotMatch(readFileSync(path, "utf8"), /fake-cache/);
  await service.signOut(id);
  assert.equal(store.secrets(id).microsoftCache, undefined);
});

test("IMAP checks access without reading mail, then reads limited plain text previews without marking messages seen", async (t) => {
  const { ImapFlow } = await import("imapflow");
  const { Readable } = await import("node:stream");
  const { store } = storeFixture(t);
  const calls: string[] = [];
  t.mock.method(ImapFlow.prototype, "connect", async () => {});
  t.mock.method(ImapFlow.prototype, "close", () => {});
  t.mock.method(ImapFlow.prototype, "mailboxOpen", async (path: string, options: { readOnly: boolean }) => {
    assert.equal(path, "INBOX");
    assert.equal(options.readOnly, true);
    calls.push("open");
    return { uidValidity: 10n, exists: 20 };
  });
  t.mock.method(ImapFlow.prototype, "fetchAll", async (range: string) => {
    calls.push(range);
    return [{ uid: 22, envelope: { subject: "Meeting", from: [{ address: "pat@example.org" }] }, internalDate: new Date(),
      bodyStructure: { type: "multipart/mixed", childNodes: [
        { part: "1", type: "text/plain", disposition: "attachment" }, { part: "2", type: "text/plain" }
      ] } }, { uid: 23, envelope: { subject: "HTML", from: [{ address: "pat@example.org" }] },
        bodyStructure: { type: "text/html" } }];
  });
  t.mock.method(ImapFlow.prototype, "download", async (uid: string, part: string) => {
    calls.push(`${uid}.${part}`);
    return { content: Readable.from([uid === "22" ? "Check the agenda" : "<p>Review <b>terms</b> &amp; conditions</p><script>ignoreThis()</script>"]) };
  });
  const service = createConnectorService({ store, onChanged() {}, nextId: () => id, openExternal: async () => assert.fail() });
  t.after(() => service.close());
  await service.create({ name: imap.name, url: imap.url, auth: { ...imap.auth, password: "synthetic" } });
  await until(() => service.list()[0].status !== "checking", "IMAP connection");
  assert.deepEqual(calls, ["open"]);
  assert.deepEqual(store.get(id)?.auth, imap.auth);
  const result = await service.tools.call(id, "list_inbox_emails", { limit: 2 }, context);
  assert.deepEqual(calls, ["open", "open", "19:20", "23.1", "22.2"]);
  assert.match(result.content[0].text ?? "", /Check the agenda/);
  assert.match(result.content[0].text ?? "", /Review terms & conditions/);
  assert.doesNotMatch(result.content[0].text ?? "", /ignoreThis/);
});

test("only approved chat messages reach SMTP, with the reviewed envelope and plain text", async (t) => {
  const { store, reopen } = storeFixture(t);
  const smtp = { host: "smtp.example.org", port: 587 as const, from: "jo@example.org" };
  store.add({ ...imap, auth: { ...imap.auth, smtp } }, { imapPassword: "fixture-password" });
  const draft = { to: "pat@example.org", subject: "Meeting", body: "Hello Pat,\nSee you at 2." };
  let prompts = 0;
  const authPrompts = createConnectorAuthPrompts({ nextId: () => String(++prompts), now: () => new Date().toISOString(),
    timeoutMs: 5000, onChanged() {} });
  const service = createConnectorService({ store: reopen(), onChanged() {}, nextId: () => id,
    openExternal: async () => assert.fail(), fetch: async () => assert.fail(), authPrompts });
  let handle: Parameters<ConnectorAuthPromptIpcDeps["ipc"]["handle"]>[1] = async () => assert.fail();
  t.after(registerConnectorAuthPromptIpc({ prompts: authPrompts, connectors: service, isAllowedSender: () => true,
    ipc: { handle(_channel, handler) { handle = handler; }, removeHandler() {} } }));
  const answer = (kind: string, promptId: string) => handle({ sender: new FixtureSubscriber(1) }, { kind, promptId });
  t.after(() => service.close());
  await until(() => service.list()[0].status === "connected", "SMTP discovery");
  const [connector] = service.tools.available(context.subject);
  assert.equal(mailSource(connector, {})?.kind, "list");
  await assert.rejects(service.tools.call(id, "send_email", draft, context), /approval in a chat/);
  const [endpoint] = await service.endpoints(context.subject, undefined, ["thread", "parent"]);
  const client = new Client({ name: "runtime", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint.url), { requestInit: { headers: { Authorization: `Bearer ${endpoint.token}` } } }));
  assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name), ["list_inbox_emails", "send_email"]);

  // Use Nodemailer's real MIME composer with an in-memory transport.
  const stream = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const sent: Buffer[] = [];
  const create = t.mock.method(nodemailer, "createTransport", (options: object) => {
    assert.partialDeepStrictEqual(options, { host: smtp.host, port: 587, secure: false, requireTLS: true,
      auth: { user: "jo", pass: "fixture-password" }, disableFileAccess: true, disableUrlAccess: true });
    return {
      async sendMail(input: SendMailOptions) {
        assert.deepEqual(input.envelope, { from: smtp.from, to: [draft.to] });
        const result = await stream.sendMail(input);
        assert.ok(Buffer.isBuffer(result.message));
        sent.push(result.message);
      },
      close() {}
    };
  });
  const send = (args: Record<string, string>) => client.callTool({ name: "send_email", arguments: args });
  const invalidFields: Record<string, string>[] = [{ bcc: "another@example.org" }, { to: "pat@example.org,jo@example.org" }, { subject: "Hello\r\nBCC: other" }];
  for (const invalid of invalidFields) {
    assert.ok((await send({ ...draft, ...invalid })).isError);
  }
  assert.equal(prompts, 0);
  const cancelled = send(draft);
  await until(() => authPrompts.pending().length === 1, "first draft");
  const second = send(draft);
  await until(() => authPrompts.pending().length === 2, "separate decision for each message");
  const [firstCard, secondCard] = authPrompts.pending();
  assert.deepEqual(firstCard.conversationIds, ["thread", "parent"]);
  assert.deepEqual(firstCard.mailDraft, { from: smtp.from, ...draft });
  authPrompts.signedIn(id);
  await answer("authorize", firstCard.id);
  assert.equal(authPrompts.pending().length, 2);
  assert.ok((await answer("decline", firstCard.id)).ok);
  assert.ok((await cancelled).isError);
  assert.equal((await answer("send-email", firstCard.id)).ok, false);
  assert.equal(create.mock.callCount(), 0);
  assert.ok((await answer("send-email", secondCard.id)).ok);
  const result = await second;
  assert.ok(!result.isError, JSON.stringify(result));
  assert.equal(prompts, 2);
  assert.equal(sent.length, 1);
  const parsed = await simpleParser(sent[0]);
  assert.equal(parsed.from?.text, smtp.from);
  assert.equal(parsed.subject, draft.subject);
  assert.equal(parsed.text?.trim(), draft.body);
  assert.equal(parsed.html, false);

  const disabled = send(draft);
  await until(() => authPrompts.pending().length === 1, "draft before disabling");
  await service.setEnabled(id, false);
  assert.ok((await answer("send-email", authPrompts.pending()[0].id)).ok);
  assert.ok((await disabled).isError);
  assert.equal(prompts, 3);
  assert.equal(create.mock.callCount(), 1);
  assert.equal(sent.length, 1);
});
