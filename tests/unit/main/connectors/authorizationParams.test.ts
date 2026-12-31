import assert from "node:assert/strict";
import test from "node:test";
import { withProviderAuthorizationParams } from "@main/connectors/authorizationParams";
import { galleryEntryForUrl } from "@shared/connectors/gallery";

const GMAIL = "https://gmailmcp.googleapis.com/mcp/v1";
/** What the MCP SDK builds when a sign-in starts without a scope: every scope in the server's protected-resource metadata. */
const everyAdvertisedScope = (scopes: string) => {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=nora");
  url.searchParams.set("scope", scopes);
  return url;
};

test("a Google sign-in asks for the gallery's pinned scope, whatever scope the SDK chose", () => {
  const url = withProviderAuthorizationParams(everyAdvertisedScope("https://mail.google.com/ https://www.googleapis.com/auth/gmail.readonly"), GMAIL);
  assert.equal(url.searchParams.get("scope"), galleryEntryForUrl(GMAIL)?.scope);
  assert.equal(url.searchParams.get("access_type"), "offline");
  assert.equal(url.searchParams.get("prompt"), "consent");
  assert.equal(url.searchParams.get("client_id"), "nora");
});

test("a Google server Nora does not list keeps the scope the SDK chose", () => {
  const url = withProviderAuthorizationParams(everyAdvertisedScope("custom"), "https://othermcp.googleapis.com/mcp/v1");
  assert.equal(url.searchParams.get("scope"), "custom");
  assert.equal(url.searchParams.get("access_type"), "offline");
});

test("other providers' authorization requests are left as built", () => {
  const original = everyAdvertisedScope("https://www.fastmail.com/dev/mcp");
  assert.equal(withProviderAuthorizationParams(original, "https://api.fastmail.com/mcp").href, original.href);
});
