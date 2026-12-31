import assert from "node:assert/strict";
import test from "node:test";
import { createDraftIntent, deliverDraftIntent } from "@/components/app/logic/nativeDraftIntent";
import type { ConversationClient } from "@/components/app/types/conversationClient.types";
import { runSchema, submitConversationCommandSchema } from "@shared/conversations/contracts";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import { provider } from "../main/execution/fixture";

test("lost instruction replies retry original create/submit identities instead of creating another native turn", async () => {
  let sequence = 0;
  const intent = createDraftIntent({ conversationId: null, provider, role: { id: "writing" }, text: "Draft a brief", workspace: {
    id: "personal", name: "Personal", kind: "personal", workspace: { projectId: "personal", checkoutId: "c", environmentId: "local", path: "/personal", branch: "", access: "write" }
  } }, () => `id-${++sequence}`);
  const commands: ConversationCommand[] = [];
  let loseReply = true;
  const client: ConversationClient = {
    async reference() { throw new Error("unused"); },
    async externalSessions() { return { status: "available", sessions: [] }; },
    async mcp() { return { kind: "unavailable", message: "unused" }; },
    async mcpApp() { return { kind: "unavailable", message: "unused" }; },
    async skills() { return { kind: "unavailable", message: "unused" }; },
    async context() { return null; },
    async execute(command) { commands.push(command); if (command.kind === "submit" && loseReply) { loseReply = false; throw new Error("Reply lost"); }
      return { commandId: command.commandId, conversationId: command.conversationId, acceptedAt: "2026-11-09T10:00:00.000Z", cursor: 1 }; },
    async header() { return null; }, async summaries() { return []; }, async history() { throw new Error("unused"); },
    async catalog() { throw new Error("unused"); }, async outputFile() { return null; }, async outputs() { return []; }, async openOutputFile() {}, subscribe() { return () => {}; }
  };
  await assert.rejects(deliverDraftIntent(client, intent), /Reply lost/);
  assert.equal(await deliverDraftIntent(client, intent), intent.submit.conversationId);
  assert.deepEqual(commands.slice(0, 2), commands.slice(2));
  assert.equal(intent.create?.role?.id, "writing");
  assert.equal(intent.submit.instruction, "Draft a brief");
});

test("direct-chat drafts name the bot, are titled after it and are stored in their home workspace", () => {
  let sequence = 0;
  const workspace = { id: "personal", name: "Personal", kind: "personal" as const,
    workspace: { projectId: "personal", checkoutId: "c", environmentId: "local", path: "/personal", branch: "", access: "write" as const } };
  const home = { ...workspace, id: "home", workspace: { ...workspace.workspace, projectId: "home" } };
  const intent = createDraftIntent({ conversationId: null, provider, role: { id: "writing" }, text: "Hello", workspace,
    direct: { request: { botId: "ada", workspaceId: "personal" }, title: "Ada", home } }, () => `id-${++sequence}`);
  assert.deepEqual(intent.create?.direct, { botId: "ada", workspaceId: "personal" });
  assert.deepEqual([intent.create?.title, intent.create?.workspace.projectId, intent.create?.role], ["Ada", "home", undefined]);
});

test("formatted text survives draft submission, IPC validation and persisted run decoding", () => {
  const text = "  " + "first\r\n".repeat(200) + "then\n" + "\tsecond\n".repeat(200);
  const intent = createDraftIntent({ conversationId: "chat", provider, role: { id: "writing" }, text, workspace: {
    id: "personal", name: "Personal", kind: "personal", workspace: { projectId: "personal", checkoutId: "c", environmentId: "local", path: "/personal", branch: "", access: "write" }
  } }, () => "id");
  const submit = submitConversationCommandSchema.parse({ ...intent.submit, chatText: text });
  const persisted = runSchema.pick({ instruction: true, chatText: true }).parse({ instruction: submit.instruction, chatText: submit.chatText });
  assert.deepEqual(persisted, { instruction: text, chatText: text });
});
