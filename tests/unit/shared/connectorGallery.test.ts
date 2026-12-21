import assert from "node:assert/strict";
import test from "node:test";
import { CONNECTOR_GALLERY, CONNECTOR_GALLERY_CATEGORIES, galleryEntriesNotAdded } from "@shared/connectors/gallery";
import { connectorInputSchema } from "@shared/connectors/contracts";

test("every remote gallery entry supports OAuth and every built-in inbox has a distinct local address", () => {
  const ids = new Set<string>(), urls = new Set<string>();
  const categories = new Set(CONNECTOR_GALLERY_CATEGORIES.map((entry) => entry.id));
  for (const entry of CONNECTOR_GALLERY) {
    assert.ok(!ids.has(entry.id), `duplicate id ${entry.id}`); ids.add(entry.id);
    assert.ok(!urls.has(entry.url), `duplicate url ${entry.url}`); urls.add(entry.url);
    assert.ok(categories.has(entry.category), `${entry.id} has an unknown category`);
    if (entry.registration === "local") {
      assert.equal(entry.category, "email");
      assert.match(entry.url, /^nora-mail:\/\//);
      assert.equal(connectorInputSchema.safeParse({ name: entry.name, url: entry.url, auth: { kind: "oauth" } }).success, false);
      continue;
    }
    assert.ok(connectorInputSchema.safeParse({ name: entry.name, url: entry.url, auth: { kind: "oauth" } }).success, `${entry.id} is not a valid connector input`);
    if (entry.registration === "client") assert.ok(entry.setup, `${entry.id} needs a client but has no setup guide`);
  }
});

test("services whose sign-in servers cannot register clients are marked as needing one", () => {
  for (const id of ["github", "asana", "render"]) assert.equal(CONNECTOR_GALLERY.find((entry) => entry.id === id)?.registration, "client", id);
});

test("entries already added by URL are left out, whatever their trailing slash or case", () => {
  const remaining = galleryEntriesNotAdded(["https://mcp.notion.com/mcp/", "HTTPS://MCP.LINEAR.APP/mcp"]);
  const ids = remaining.map((entry) => entry.id);
  assert.ok(!ids.includes("notion") && !ids.includes("linear"));
  assert.equal(remaining.length, CONNECTOR_GALLERY.length - 2);
});
