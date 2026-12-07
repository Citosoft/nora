import assert from "node:assert/strict";
import test from "node:test";
import { buildSideChatContextPrompt, parseSideChatCommand } from "@shared/conversations/sideChat";

test("parseSideChatCommand recognizes /btw and /side with or without inline prompts", () => {
  assert.deepEqual(parseSideChatCommand("/btw what does this hook return?"), { matched: true, prompt: "what does this hook return?" });
  assert.deepEqual(parseSideChatCommand("  /SIDE   explain the diff  "), { matched: true, prompt: "explain the diff" });
  assert.deepEqual(parseSideChatCommand("/btw"), { matched: true, prompt: "" });
  assert.deepEqual(parseSideChatCommand("/side\nmultiline question"), { matched: true, prompt: "multiline question" });
  assert.deepEqual(parseSideChatCommand("/between not a match"), { matched: false });
  assert.deepEqual(parseSideChatCommand("regular message"), { matched: false });
});

test("buildSideChatContextPrompt wraps parent thread excerpts read-only and bounds size", () => {
  const prompt = buildSideChatContextPrompt("Is this safe?", "Refactor auth", [
    { role: "user", text: "Update token refresh" },
    { role: "assistant", text: "Moved refresh into middleware." }
  ]);
  assert.match(prompt, /Main thread title: Refactor auth/);
  assert.match(prompt, /User: Update token refresh/);
  assert.match(prompt, /Assistant: Moved refresh into middleware\./);
  assert.match(prompt, /Side question:\nIs this safe\?$/);

  assert.equal(buildSideChatContextPrompt("Quick check", null, []), "Quick check");
});
