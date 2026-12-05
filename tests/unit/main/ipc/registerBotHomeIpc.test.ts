import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createBotHomeStore } from "@main/bots/home/store";
import { registerBotHomeIpc } from "@main/ipc/registerBotHomeIpc";
import { botHomeChannel } from "@shared/bots/homeGateway";
import type { BotHomeReply } from "@shared/ipc/types/botHomeGateway.types";
import type { ConversationInvocation } from "@main/types/execution/gateway.types";
import { bot } from "../../shared/bots/fixtures";

test("registerBotHomeIpc validates sender, serves bot home mutations, syncs SOUL.md and opens folder", async (t) => {
  const noraRoot = mkdtempSync(join(tmpdir(), "nora-home-ipc-"));
  t.after(() => rmSync(noraRoot, { recursive: true, force: true }));
  const botHome = createBotHomeStore({ noraRoot });
  const ada = bot("ada");
  const handlers = new Map<string, (event: ConversationInvocation, input: unknown) => Promise<BotHomeReply>>();
  const synced: string[] = [];
  const opened: string[] = [];

  const cleanup = registerBotHomeIpc({
    ipc: {
      handle: (channel, handler) => { handlers.set(channel, handler); },
      removeHandler: (channel) => { handlers.delete(channel); }
    },
    botHome,
    findBot: (_ws, id) => id === "ada" ? { bot: ada, sharedWorkspacePath: null } : null,
    syncSoulToBot: async (_b, instructions) => { synced.push(instructions); },
    openFolder: async (folder) => { opened.push(folder); },
    isAllowedSender: (event) => event.sender.id === 1
  });

  const handler = handlers.get(botHomeChannel);
  assert.ok(handler);
  const okEvent = { sender: { id: 1 } } as ConversationInvocation;
  const badEvent = { sender: { id: 2 } } as ConversationInvocation;

  const denied = await handler(badEvent, { kind: "read", botId: "ada", workspaceId: null });
  assert.equal(denied.ok, false);

  const written = await handler(okEvent, { kind: "write-file", botId: "ada", workspaceId: null, file: "SOUL.md", content: "# Ada\nNew soul." });
  assert.equal(written.ok, true);
  assert.deepEqual(synced, ["# Ada\nNew soul."]);

  const savedSkill = await handler(okEvent, { kind: "save-skill", botId: "ada", workspaceId: null, skillId: "deploy", content: "# Deploy\nSteps." });
  assert.equal(savedSkill.ok, true);
  if (savedSkill.ok) assert.equal(savedSkill.snapshot.skills.length, 1);

  const imported = await handler(okEvent, { kind: "import-knowledge", botId: "ada", workspaceId: null, fileName: "faq.md",
    content: Buffer.from("# FAQ\nRefunds take five days.").toString("base64"), encoding: "base64" });
  assert.equal(imported.ok, true);
  if (imported.ok) assert.deepEqual(imported.snapshot.knowledge.map((file) => file.fileName), ["faq.md"]);
  const readBack = await handler(okEvent, { kind: "read-knowledge", botId: "ada", workspaceId: null, fileName: "faq.md" });
  assert.equal(readBack.ok ? readBack.knowledgeContent : null, "# FAQ\nRefunds take five days.");
  const removed = await handler(okEvent, { kind: "delete-knowledge", botId: "ada", workspaceId: null, fileName: "faq.md" });
  assert.equal(removed.ok ? removed.snapshot.knowledge.length : -1, 0);
  const missing = await handler(okEvent, { kind: "read-knowledge", botId: "ada", workspaceId: null, fileName: "faq.md" });
  assert.equal(missing.ok, false);

  const openedReply = await handler(okEvent, { kind: "open-folder", botId: "ada", workspaceId: null });
  assert.equal(openedReply.ok, true);
  assert.equal(opened.length, 1);
  assert.ok(opened[0].endsWith(join("bots", "ada")));

  cleanup();
  assert.equal(handlers.size, 0);
});
