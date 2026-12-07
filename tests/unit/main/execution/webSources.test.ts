import assert from "node:assert/strict";
import test from "node:test";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { ClaudeToolActivity } from "@main/providers/claude/toolActivity";
import { normalizeCodexTool } from "@main/providers/codex/toolActivity";
import { applyAcpToolUpdate } from "@main/providers/acp/normalize";
import { timelineItemSchema } from "@shared/conversations/contracts";

const identity = { id: "tool-1", runId: "run-1", createdAt: "2026-11-20T10:00:00.000Z" };

test("ClaudeToolActivity extracts webSources from WebSearch tool_use_result and WebFetch input/output", () => {
  const activity = new ClaudeToolActivity();
  const callFrames = activity.accept({
    type: "assistant",
    uuid: "m1",
    message: {
      content: [
        { type: "tool_use", id: "ws-1", name: "WebSearch", input: { query: "electron release notes" } },
        { type: "tool_use", id: "wf-1", name: "WebFetch", input: { url: "https://www.electronjs.org/releases/stable", prompt: "Summarize" } }
      ]
    }
  } as unknown as SDKMessage);
  assert.equal(callFrames[0]?.details?.category, "search");
  assert.deepEqual(callFrames[1]?.details?.webSources, [{ url: "https://www.electronjs.org/releases/stable" }]);

  const searchResultFrames = activity.accept({
    type: "user",
    uuid: "m2",
    tool_use_result: {
      query: "electron release notes",
      durationSeconds: 1.2,
      results: [
        {
          tool_use_id: "ws-1",
          content: [
            { title: "Electron Releases", url: "https://www.electronjs.org/releases/stable" },
            { title: "Electron Blog", url: "https://www.electronjs.org/blog" }
          ]
        }
      ]
    },
    message: {
      content: [{ type: "tool_result", tool_use_id: "ws-1", content: "Search completed." }]
    }
  } as unknown as SDKMessage);
  assert.deepEqual(searchResultFrames[0]?.details?.webSources, [
    { url: "https://www.electronjs.org/releases/stable", title: "Electron Releases" },
    { url: "https://www.electronjs.org/blog", title: "Electron Blog" }
  ]);
});

test("Codex normalizeCodexTool extracts webSources from webSearch action url, sources, and MCP web search tools", () => {
  const openPage = normalizeCodexTool(
    { id: "x", type: "webSearch", query: "", action: { type: "openPage", url: "https://example.com/docs" } },
    identity,
    true
  );
  assert.ok(openPage);
  assert.deepEqual(openPage.details?.webSources, [{ url: "https://example.com/docs" }]);
  assert.doesNotThrow(() => timelineItemSchema.parse(openPage));

  const withSources = normalizeCodexTool(
    {
      id: "x2",
      type: "webSearch",
      query: "node test runner",
      action: {
        type: "search",
        query: "node test runner",
        sources: [{ type: "url", url: "https://nodejs.org/api/test.html", title: "Node Test Runner" }]
      }
    },
    identity,
    true
  );
  assert.deepEqual(withSources?.details?.webSources, [{ url: "https://nodejs.org/api/test.html", title: "Node Test Runner" }]);

  const mcpSearch = normalizeCodexTool(
    {
      id: "x3",
      type: "mcpToolCall",
      server: "tavily",
      tool: "tavily_search",
      arguments: { query: "electron" },
      result: { content: [], structuredContent: { results: [{ title: "Electron", url: "https://www.electronjs.org/" }] } }
    },
    identity,
    true
  );
  assert.deepEqual(mcpSearch?.details?.webSources, [{ url: "https://www.electronjs.org/", title: "Electron" }]);
});

test("ACP applyAcpToolUpdate extracts webSources from search resource_links and web search rawOutput", () => {
  const search = applyAcpToolUpdate(undefined, {
    toolCallId: "acp-1",
    title: "google_web_search",
    kind: "search",
    status: "completed",
    content: [
      { type: "content", content: { type: "resource_link", uri: "https://example.org/spec", name: "spec", title: "ACP Spec" } }
    ],
    rawOutput: {
      groundingChunks: [{ web: { uri: "https://docs.example.org/overview", title: "Overview" } }]
    }
  }, identity);
  assert.ok(search);
  assert.deepEqual(search.details?.webSources, [
    { url: "https://example.org/spec", title: "ACP Spec" },
    { url: "https://docs.example.org/overview", title: "Overview" }
  ]);
  assert.doesNotThrow(() => timelineItemSchema.parse(search));
});
