import assert from "node:assert/strict";
import test from "node:test";
import { formatCdpAxTree } from "@main/browser/axTreeFormatter";
import type { CdpAxNode } from "@main/types/browser/browserCdp.types";

test("formatCdpAxTree assigns @eN refs to interactive nodes and formats hierarchy", () => {
  const nodes: CdpAxNode[] = [
    { nodeId: "1", role: { value: "RootWebArea" }, name: { value: "Login" }, childIds: ["2", "3", "4"] },
    { nodeId: "2", role: { value: "heading" }, name: { value: "Sign in" }, properties: [{ name: "level", value: { value: 1 } }] },
    { nodeId: "3", role: { value: "textbox" }, name: { value: "Email" }, value: { value: "ada@example.com" }, backendDOMNodeId: 101, properties: [{ name: "focused", value: { value: true } }] },
    { nodeId: "4", role: { value: "button" }, name: { value: "Continue" }, backendDOMNodeId: 102 }
  ];

  const result = formatCdpAxTree(nodes);
  assert.equal(result.elementCount, 2);
  assert.equal(result.truncated, false);
  assert.equal(result.refs.get("@e1"), 101);
  assert.equal(result.refs.get("@e2"), 102);
  assert.match(result.tree, /RootWebArea "Login"/);
  assert.match(result.tree, /heading "Sign in" \(level=1\)/);
  assert.match(result.tree, /\[@e1\] textbox "Email" value="ada@example\.com" \(focused\)/);
  assert.match(result.tree, /\[@e2\] button "Continue"/);
});

test("formatCdpAxTree respects interactiveOnly and maxNodes truncation", () => {
  const nodes: CdpAxNode[] = [
    { nodeId: "1", role: { value: "RootWebArea" }, name: { value: "Page" }, childIds: ["2", "3", "4"] },
    { nodeId: "2", role: { value: "StaticText" }, name: { value: "Body copy" } },
    { nodeId: "3", role: { value: "link" }, name: { value: "Docs" }, backendDOMNodeId: 201 },
    { nodeId: "4", role: { value: "button" }, name: { value: "Submit" }, backendDOMNodeId: 202 }
  ];

  const interactive = formatCdpAxTree(nodes, { interactiveOnly: true });
  assert.equal(interactive.elementCount, 2);
  assert.doesNotMatch(interactive.tree, /Body copy/);
  assert.match(interactive.tree, /\[@e1\] link "Docs"/);
  assert.match(interactive.tree, /\[@e2\] button "Submit"/);
});
