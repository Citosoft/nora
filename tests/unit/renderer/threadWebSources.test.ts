import assert from "node:assert/strict";
import test from "node:test";
import type { TimelineItem, ToolActivity } from "@shared/types/conversation/contracts.types";
import { collectThreadWebSources } from "@/components/app/logic/thread-workspace/webSources";

function toolItem(id: string, overrides: Partial<ToolActivity> & Pick<ToolActivity, "label">): ToolActivity {
  return {
    id,
    runId: "run-1",
    createdAt: "2026-11-20T10:00:00.000Z",
    kind: "tool",
    output: "",
    state: "completed",
    details: { category: "search" },
    ...overrides
  };
}

test("collectThreadWebSources collects structured webSources newest-first and deduplicates with title upgrades", () => {
  const items: TimelineItem[] = [
    toolItem("t1", {
      label: "WebSearch",
      createdAt: "2026-11-20T10:00:00.000Z",
      details: {
        category: "search",
        webSources: [
          { url: "https://www.example.com/docs/intro" },
          { url: "https://nodejs.org/api/test.html", title: "Node.js Test Runner" }
        ]
      }
    }),
    toolItem("t2", {
      label: "WebFetch",
      createdAt: "2026-11-20T10:01:00.000Z",
      details: {
        category: "search",
        webSources: [
          { url: "https://www.example.com/docs/intro", title: "Example Docs" }
        ]
      }
    })
  ];
  const sources = collectThreadWebSources(items);
  assert.deepEqual(sources.map((source) => ({ url: source.url, title: source.title, host: source.host, itemId: source.itemId })), [
    { url: "https://www.example.com/docs/intro", title: "Example Docs", host: "example.com", itemId: "t2" },
    { url: "https://nodejs.org/api/test.html", title: "Node.js Test Runner", host: "nodejs.org", itemId: "t1" }
  ]);
});

test("collectThreadWebSources falls back to links in web search tool output and ignores local code search tools", () => {
  const items: TimelineItem[] = [
    toolItem("grep", {
      label: "Grep",
      output: "src/app.ts:12: // see https://local-comment.example.com/ignored",
      details: { category: "file" }
    }),
    toolItem("failed-search", {
      label: "WebSearch",
      state: "failed",
      output: "Failed fetching https://failed.example.com/page",
      details: { category: "search" }
    }),
    toolItem("mcp-search", {
      label: "mcp__exa__web_search_exa",
      output: "Results:\n- [Electron Docs](https://www.electronjs.org/docs/latest)\n- Also see https://react.dev/reference/react.",
      details: { category: "integration", detail: "exa" }
    }),
    toolItem("open-page", {
      label: "Open page",
      output: "",
      details: { category: "search", input: "https://developer.mozilla.org/en-US/docs/Web/API" }
    })
  ];
  const sources = collectThreadWebSources(items);
  assert.deepEqual(sources.map((source) => ({ url: source.url, title: source.title })), [
    { url: "https://developer.mozilla.org/en-US/docs/Web/API", title: null },
    { url: "https://react.dev/reference/react", title: null },
    { url: "https://www.electronjs.org/docs/latest", title: "Electron Docs" }
  ]);
});

test("collectThreadWebSources rejects non-http(s) URLs", () => {
  const items: TimelineItem[] = [
    toolItem("t1", {
      label: "WebSearch",
      output: "[Bad](javascript:alert(1)) [Local](file:///etc/passwd) [Good](https://safe.example.com)",
      details: {
        category: "search",
        webSources: [{ url: "javascript:void(0)", title: "XSS" }, { url: "https://safe.example.com", title: "Safe" }]
      }
    })
  ];
  const sources = collectThreadWebSources(items);
  assert.deepEqual(sources.map((source) => source.url), ["https://safe.example.com/"]);
});
