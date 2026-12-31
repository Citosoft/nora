import assert from "node:assert/strict";
import test from "node:test";
import { buildHtmlPreview } from "@main/helpers/htmlPreview";
import { buildMcpAppCsp } from "@main/helpers/mcpAppCsp";
import { isBlockedHostedFrameNavigation } from "@main/helpers/hostedFrameNavigation";

test("previewed pages keep their doctype first and fragments get a page", () => {
  assert.match(buildHtmlPreview("<!doctype html><html></html>").html, /^<!doctype html><html>/);
  assert.match(buildHtmlPreview("<p>Hi</p>").html, /^<!doctype html>[\s\S]*<p>Hi<\/p>/);
});

test("previewed pages cannot send requests, embed sites or submit forms", () => {
  const { csp, permissions } = buildHtmlPreview("<p>Hi</p>");
  const policy = buildMcpAppCsp(csp);
  assert.match(policy, /connect-src 'none'/);
  assert.match(policy, /frame-src 'none'/);
  assert.match(policy, /form-action 'none'/);
  assert.deepEqual(permissions, {});
});

test("a hosted page cannot navigate its frame elsewhere", () => {
  const page = `nora-account://app-${"a".repeat(32)}/`;
  const blocked = (from: string, to: string): boolean => isBlockedHostedFrameNavigation(from, to, "nora-account");
  assert.equal(blocked(page, "https://example.com/?data=1"), true);
  assert.equal(blocked(page, "nora-account://renderer/"), true);
  assert.equal(blocked(page, `nora-account://app-${"b".repeat(32)}/`), false);
  assert.equal(blocked("", page), false);
  assert.equal(blocked("https://challenges.cloudflare.com/", "https://example.com/"), false);
});
