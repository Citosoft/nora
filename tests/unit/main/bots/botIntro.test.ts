import assert from "node:assert/strict";
import test from "node:test";
import { sendBotCreatedIntro } from "@main/bots/direct/intro";
import { isBotIntroPrompt } from "@shared/bots/intro";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import { bot } from "../../shared/bots/fixtures";

test("sendBotCreatedIntro creates a direct chat and submits an intro prompt for the new bot", async () => {
  const commands: ConversationCommand[] = [];
  let seq = 0;
  const workspace = {
    id: "ws-1",
    name: "App",
    kind: "repository" as const,
    workspace: { projectId: "ws-1", environmentId: "local", checkoutId: "ws-1:root", path: "/tmp/app", branch: "main", access: "write" as const },
    checkouts: []
  };
  const ada = bot("ada", { kind: "global" }, { name: "Ada", role: "QA Lead" });

  const conversationId = await sendBotCreatedIntro({
    host: {
      summaries: () => [],
      execute: async (command) => {
        commands.push(command);
        return {
          commandId: command.commandId,
          conversationId: command.conversationId,
          cursor: ++seq,
          acceptedAt: "2026-12-10T13:00:00.000Z"
        };
      }
    },
    nextId: () => `id-${++seq}`,
    workspaces: () => [{ id: workspace.id, name: workspace.name, workspace: workspace.workspace }]
  }, ada, workspace);

  assert.ok(conversationId);
  assert.equal(commands.length, 2);
  assert.equal(commands[0].kind, "create");
  if (commands[0].kind === "create") {
    assert.deepEqual(commands[0].direct, { botId: "ada", workspaceId: "ws-1" });
  }
  assert.equal(commands[1].kind, "submit");
  if (commands[1].kind === "submit") {
    assert.equal(commands[1].conversationId, conversationId);
    assert.ok(isBotIntroPrompt(commands[1].instruction));
    assert.match(commands[1].instruction, /Ada/);
  }
});
