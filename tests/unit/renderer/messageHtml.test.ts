import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Element } from "hast";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import { fencedHtml, htmlPreviewHeight, isCompleteHtmlPage } from "@/components/app/logic/htmlPreview";
import { HTML_PREVIEW_SIZE_MESSAGE } from "@shared/conversations/htmlPreview";

const render = (text: string): string => renderToStaticMarkup(createElement(MarkdownRenderer, { renderHtml: true, onLinkClick: () => {}, children: text }));

test("safe HTML in a reply renders", () => {
  const html = render("Press <kbd>K</kbd>\n\n<details>\n<summary>More</summary>\n\nHidden **text**\n\n</details>");
  assert.match(html, /<kbd>K<\/kbd>/);
  assert.match(html, /<details>[\s\S]*<summary>More<\/summary>[\s\S]*<strong[^>]*>text<\/strong>[\s\S]*<\/details>/);
});

test("tags an agent only mentions stay visible", () => {
  assert.match(render("Wrap it in <Provider> and close </Provider>"), /&lt;Provider&gt; and close &lt;\/Provider&gt;/);
  assert.match(render("Use a <table> element here"), /Use a &lt;table&gt; element here/);
  assert.match(render("The Array<string> type"), /Array&lt;string&gt;/);
  assert.match(render("<!-- note -->"), /&lt;!-- note --&gt;/);
});

test("active HTML in a reply never becomes markup", () => {
  const html = render('<script>alert(1)</script>\n\n<div onclick="alert(1)" style="position:fixed">Hi</div>\n\n<a href="javascript:alert(1)">x</a>');
  assert.doesNotMatch(html, /<script|<[^>]+onclick|<[^>]+style=|href="javascript/);
  assert.match(html, /<div>Hi<\/div>/);
});

test("file links still work beside HTML", () => {
  assert.match(render("<kbd>K</kbd> [file](file:///tmp/a.ts)"), /href="file:\/\/\/tmp\/a\.ts"/);
});

test("only fenced html blocks can be previewed", () => {
  const pre = (language: string, value: string): Element => ({ type: "element", tagName: "pre", properties: {}, children: [
    { type: "element", tagName: "code", properties: { className: [`language-${language}`] }, children: [{ type: "text", value }] }] });
  assert.equal(fencedHtml(pre("html", "<p>Hi</p>\n")), "<p>Hi</p>\n");
  assert.equal(fencedHtml(pre("tsx", "<p>Hi</p>")), null);
  assert.equal(fencedHtml(pre("html", " ")), null);
  assert.match(render("```html\n<p>Hi</p>\n```"), /Preview/);
  assert.doesNotMatch(render("```tsx\n<p>Hi</p>\n```"), /Preview/);
});

test("finished pages open as a preview; snippets and streaming pages do not", () => {
  assert.equal(isCompleteHtmlPage("<!doctype html>\n<html><body></body></html>\n"), true);
  assert.equal(isCompleteHtmlPage("<!-- demo -->\n<html lang=\"en\"></html>"), true);
  assert.equal(isCompleteHtmlPage("<!doctype html>\n<html><body>"), false);
  assert.equal(isCompleteHtmlPage("<button>Save</button>"), false);
});

test("a page can only suggest a bounded height", () => {
  assert.equal(htmlPreviewHeight({ type: HTML_PREVIEW_SIZE_MESSAGE, height: 200.2 }), 201);
  assert.equal(htmlPreviewHeight({ type: HTML_PREVIEW_SIZE_MESSAGE, height: 1e9 }), 640);
  assert.equal(htmlPreviewHeight({ type: HTML_PREVIEW_SIZE_MESSAGE, height: 0 }), 48);
  assert.equal(htmlPreviewHeight({ type: "other", height: 200 }), null);
});
