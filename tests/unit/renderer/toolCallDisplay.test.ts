import assert from "node:assert/strict";
import test from "node:test";
import { humanizeToolName, toolCallDisplay } from "@/components/app/logic/toolCallDisplay";
import type { ToolActivity, ToolDetails } from "@shared/types/conversation/contracts.types";
import type { McpServer } from "@shared/types/provider/mcp.types";

function call(label: string, details: Partial<ToolDetails> = {}): ToolActivity {
  return { id: label, runId: "turn", kind: "tool", label, state: "completed", output: "", createdAt: "2026-12-11T10:00:00.000Z",
    details: { category: "integration", ...details } };
}

function server(name: string, tools: readonly string[] = []): McpServer {
  return { name, status: "connected", authStatus: "authenticated", scope: "global", canLogin: false, tools: tools.map((tool) => ({ name: tool })),
    logo: { kind: "domain", domain: "example.com" } };
}

test("Claude-qualified connector tools match their server even when Claude sanitized its name", () => {
  const gmail = server("claude.ai Gmail", ["search_threads"]);
  const display = toolCallDisplay(call("mcp__claude_ai_Gmail__search_threads"), [server("claude.ai Drive"), gmail]);
  assert.equal(display.connector, gmail);
  assert.equal(display.label, "Gmail · Search threads");
});

test("Nora's own tools use their catalog title from Claude and Codex", () => {
  assert.equal(toolCallDisplay(call("mcp__nora__obsidian_write_note"), []).label, "Create or update an Obsidian note");
  assert.equal(toolCallDisplay(call("obsidian_write_note", { detail: "nora" }), []).label, "Create or update an Obsidian note");
});

test("Codex tools match the server reported beside them", () => {
  const linear = server("linear", ["list_issues"]);
  assert.deepEqual(toolCallDisplay(call("list_issues", { detail: "linear" }), [linear]), { label: "linear · List issues", connector: linear });
});

test("unknown servers still read as friendly names, and built-in tools keep their name", () => {
  assert.deepEqual(toolCallDisplay(call("mcp__claude_ai_Zoho_Mail__ZohoMail_list_accounts"), []), { label: "Zoho Mail · Zoho mail list accounts" });
  assert.deepEqual(toolCallDisplay(call("Bash", { category: "command" }), [server("bash")]), { label: "Bash" });
});

test("tool names humanize across naming styles", () => {
  assert.equal(humanizeToolName("search_threads"), "Search threads");
  assert.equal(humanizeToolName("listItems"), "List items");
  assert.equal(humanizeToolName("execute-SQL"), "Execute SQL");
});
