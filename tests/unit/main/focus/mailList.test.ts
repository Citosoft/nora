import test from "node:test";
import assert from "node:assert/strict";
import { createHomeFocus } from "@main/focus/homeFocus";
import { readMailList } from "@main/focus/mailList";
import { mailSource } from "@shared/focus/mail";
import type { Connector } from "@shared/types/connectors/connectors.types";

const work: Connector = {
  id: "work", name: "Work", serverName: "work", url: "https://example.org/mcp", enabled: true,
  auth: { kind: "oauth", signedIn: true, customClient: false },
  access: { workspaces: { kind: "all" }, bots: { kind: "all" } }, status: "connected",
  tools: [{ name: "send_email" }, { name: "list-mail-folder-messages", inputSchema: {
    properties: { mailFolderId: { type: "string" }, top: { type: "integer" } }, required: ["mailFolderId"]
  } }]
};
const date = new Date().toISOString();
const webLink = "https://outlook.office.com/mail/inbox/id/ABC";
const outlook = { id: "1", subject: "Contract", conversationId: "a", receivedDateTime: date, webLink,
  from: { emailAddress: { address: "pat@example.org" } }, bodyPreview: "Please sign today." };

test("only selected compatible inboxes join one review, once across workspaces", async () => {
  const calls: string[] = [];
  const choices: Record<string, boolean> = {};
  const scan = createHomeFocus({ workspaces: () => [{ id: "one", name: "One", kind: "repository" }, { id: "two", name: "Two", kind: "folder" }], connectors: {
    available: () => [work, { ...work, id: "personal", name: "Personal", tools: [{ name: "list_inbox_emails" }] }],
    async call(id, tool, args, context) {
      calls.push(id);
      assert.equal(context.caller.kind, "home-mail");
      if (id === "work") {
        assert.equal(tool, "list-mail-folder-messages");
        assert.deepEqual(args, { mailFolderId: "inbox", top: 30 });
        return { content: [], structuredContent: { value: [outlook] } };
      }
      return { content: [{ type: "text", text: JSON.stringify([{ uid: 1, date, subject: "Plan", from: "Ben", text: "Review this.\n> old" }]) }] };
    }
  }, triage: {
    enabled: () => true, settingsChanged() {}, mailSources: () => choices,
    async command() {},
    async evaluate(messages) {
      assert.equal(messages.length, 2);
      const [a, b] = messages;
      assert.ok("read" in a && "read" in b);
      assert.notEqual(a.key, b.key);
      assert.equal(a.account, "Work");
      assert.equal(a.url, webLink);
      assert.equal(a.sender, "pat@example.org");
      assert.deepEqual(await a.read(), { excerpt: "Please sign today.", previewOnly: true });
      assert.equal(b.url, null);
      assert.deepEqual(await b.read(), { excerpt: "Review this.", previewOnly: false });
      return { status: "ready", actions: [] };
    }
  } });
  assert.equal((await scan()).mail, "unselected");
  assert.deepEqual(calls, []);
  choices.work = choices.personal = true;
  assert.equal((await scan()).status, "ready");
  assert.deepEqual(calls, ["work", "personal"]);
});

test("unknown required arguments, chat and mutation tools never qualify", () => {
  for (const name of ["list_messages", "send_email", "delete_emails", "mark_as_read", "list_inbox_emails"]) {
    const inputSchema = name === "list_inbox_emails" ? { required: ["userId"] } : undefined;
    assert.equal(mailSource({ ...work, tools: [{ name, inputSchema }] }, { work: true }), undefined);
  }
});

test("keep latest inbox mail, reject foreign links and isolate malformed rows", async () => {
  const result = readMailList("work", "Work", { content: [], structuredContent: { messages: [
    { ...outlook, id: "old", receivedDateTime: new Date(Date.parse(date) - 1000).toISOString() },
    { ...outlook, webLink: "https://outlook.office.com.evil.example/mail/inbox/", body: { contentType: "text", content: "Sign by Friday." } },
    { ...outlook, conversationId: "b", folder: "Sent" }, { ...outlook, conversationId: "c", isDraft: true },
    { ...outlook, conversationId: "d", receivedDateTime: "2000-01-01" }, {}
  ] } });
  assert.equal(result.status, "incomplete");
  assert.equal(result.messages.length, 1);
  assert.equal(result.messages[0].url, null);
  assert.deepEqual(await result.messages[0].read(), { excerpt: "Sign by Friday.", previewOnly: false });
});

test("Fastmail inbox queries are opt-in and normalize JMAP email addresses", async () => {
  const fastmail = { ...work, url: "https://api.fastmail.com/mcp", tools: [{ name: "search_emails",
    inputSchema: { properties: { query: { type: "string" }, limit: { type: "integer" } }, required: ["query"] } }] };
  assert.deepEqual(mailSource(fastmail, {}), { selected: false, kind: "list", tool: "search_emails", args: { query: "in:Inbox", limit: 30 } });
  const response = readMailList("fm", "Fastmail", { content: [], structuredContent: { list: [
    { id: "abc", from: [{ email: "jo@example.org" }], receivedAt: date, preview: "Review by Friday" }
  ] } });
  assert.equal(response.messages[0].sender, "jo@example.org");
  assert.equal((await response.messages[0].read()).excerpt, "Review by Friday");
});
