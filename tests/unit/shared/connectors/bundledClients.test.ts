import { bundledFamilyFor, hasBundledClient } from "@shared/connectors/bundledClients";
import { CONNECTOR_GALLERY, needsOwnClient } from "@shared/connectors/gallery";
import assert from "node:assert/strict";
import test from "node:test";

const calendar = CONNECTOR_GALLERY.find((entry) => entry.id === "google-calendar")!;
const slack = CONNECTOR_GALLERY.find((entry) => entry.id === "slack")!;

test("Google's Workspace servers belong to one family; other services do not", () => {
  assert.equal(bundledFamilyFor(calendar.url)?.id, "google");
  assert.equal(bundledFamilyFor("https://gmailmcp.googleapis.com/mcp/v1")?.id, "google");
  assert.equal(bundledFamilyFor(slack.url), undefined);
  assert.equal(bundledFamilyFor("not a url"), undefined);
});

test("a build supplies a client only for the families it has credentials for", () => {
  assert.equal(hasBundledClient(calendar.url, ["google"]), true);
  assert.equal(hasBundledClient(calendar.url, []), false);
  assert.equal(hasBundledClient(slack.url, ["google"]), false);
});

test("needsOwnClient drops only for a family the build covers", () => {
  assert.equal(needsOwnClient(calendar, []), true);
  assert.equal(needsOwnClient(calendar, ["google"]), false);
  assert.equal(needsOwnClient(slack, ["google"]), true);
});
