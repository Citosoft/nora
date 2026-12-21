import test from "node:test";
import assert from "node:assert/strict";
import type { HomeTriage } from "@main/types/focus/home.types";
import { searchGmail } from "@main/focus/gmail";
import { createHomeFocus } from "@main/focus/homeFocus";
import type { Connector } from "@shared/types/connectors/connectors.types";

const url = "https://mail.google.com/mail/u/0/#inbox/aa";
const message = { id: "a", date: "2026-12-11T12:00:00Z", subject: "Contract", sender: "pat@example.com", labelIds: ["INBOX"], snippet: "Hi there" };
const connector: Connector = {
  id: "c", name: "Gmail", serverName: "gmail", url: "https://gmailmcp.googleapis.com/mcp/v1", enabled: true,
  auth: { kind: "oauth", signedIn: true, customClient: false }, access: { workspaces: { kind: "all" }, bots: { kind: "all" } }, status: "connected", tools: []
};

const triage: HomeTriage = {
  mailSources: () => ({}), enabled: () => true,
  settingsChanged() {},
  async command() {},
  async evaluate(messages) {
    assert.equal(messages.length, 1);
    assert.ok("read" in messages[0]);
    assert.deepEqual(await messages[0].read(), { excerpt: "Private introduction. Could you review the contract? Deadline is Friday.", previewOnly: false });
    assert.equal(messages[0].url, url);
    return { status: "ready", actions: [] };
  }
};

test("reads once across workspaces and sends only eligible current messages to triage", async () => {
  const calls: string[] = [];
  const read = createHomeFocus({ triage, workspaces: () => [{ id: "one", name: "One", kind: "repository" }, { id: "two", name: "Two", kind: "folder" }], connectors: {
    available: () => [connector],
    async call(id, tool, args, context) {
      assert.equal(id, connector.id);
      assert.deepEqual(context, { caller: { kind: "home-mail" }, subject: { workspaceId: "one", botId: null } });
      calls.push(tool);
      if (tool === "search_threads") return { content: [], structuredContent: { threads: [
        { messages: [message], viewUrl: url },
        { messages: [{ ...message, labelIds: ["INBOX", "SENT"] }] },
        { messages: [{ ...message, labelIds: ["CATEGORY_PROMOTIONS", "INBOX"] }] },
        { messages: [{ ...message, labelIds: [] }] }
      ] } };
      assert.deepEqual(args, { messageId: "a", messageFormat: "PLAIN_TEXT" });
      return { content: [{ type: "text", text: JSON.stringify({ id: "a", plaintextBody: "Private introduction. Could you review the contract? Deadline is Friday.\nOn Friday Pat wrote:\nPlease cancel." }) }] };
    }
  } });
  const [first, second] = await Promise.all([read(), read()]);
  assert.deepEqual(first, second);
  assert.deepEqual(calls, ["search_threads", "get_message"]);
  assert.equal(first.status, "ready");
  assert.doesNotMatch(JSON.stringify(first), /Private|cancel/);
});

test("unavailable bodies use labelled previews and reject foreign links", async () => {
  const result = await searchGmail("c", async (tool) => tool === "search_threads" ? { content: [], structuredContent: {
    threads: [url, "https://example.org/mail/"].map((viewUrl) => ({ viewUrl, messages: [{ ...message, snippet: "Please approve the plan." }] }))
  } } : { content: [], isError: true });
  assert.equal(result.status, "incomplete");
  assert.equal(result.messages.length, 1);
  assert.deepEqual(await result.messages[0].read(), { previewOnly: true, excerpt: "Please approve the plan." });
});

test("skips signed-out, disabled and inaccessible mail accounts", async () => {
  const scan = createHomeFocus({ triage, workspaces: () => [{ id: "one", name: "One", kind: "repository" }], connectors: {
    available: () => [{ ...connector, status: "needs-auth" }, { ...connector, id: "off", enabled: false }],
    call: async () => assert.fail("unexpected read")
  } });
  assert.deepEqual(await scan(), { status: "ready", mail: "needs-sign-in", actions: [] });
});

test("when disabled even a manual refresh makes no connector calls", async () => {
  const read = createHomeFocus({ triage: { ...triage, enabled: () => false }, workspaces: () => [{ id: "one", name: "One", kind: "repository" }],
    connectors: { available: () => assert.fail("unexpected lookup"), call: async () => assert.fail("unexpected call") } });
  assert.deepEqual(await read(), { status: "disabled", actions: [] });
});

test("a missing Gmail account does not prevent Home review", async () => {
  const read = createHomeFocus({ triage: { ...triage, async evaluate(candidates) {
    assert.equal(candidates.length, 1);
    assert.ok("item" in candidates[0]);
    assert.equal(candidates[0].item.kind, "workflow");
    return { status: "ready", actions: [] };
  } }, workspaces: () => [], connectors: {
    available: () => [], call: async () => assert.fail("unexpected call")
  } });
  const result = await read([{ kind: "workflow", ref: "w", source: "Workflow", title: "Paused", detail: "Approve an update", at: "" }]);
  assert.deepEqual(result, { status: "ready", actions: [], mail: "not-connected" });
});
