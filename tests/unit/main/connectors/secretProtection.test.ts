import assert from "node:assert/strict";
import test from "node:test";
import { connectorSecretProtection } from "@main/connectors/secretProtection";

test("Google's servers are recognised by address; mail by what it saves; everything else is standard", () => {
  assert.equal(connectorSecretProtection("https://calendarmcp.googleapis.com/mcp/v1"), "google");
  assert.equal(connectorSecretProtection("https://gmailmcp.googleapis.com/mcp/v1", { headerValue: "x" }), "google");
  assert.equal(connectorSecretProtection("https://mcp.linear.app/mcp"), "standard");
  assert.equal(connectorSecretProtection("https://googleapis.com.example.com/mcp"), "standard");
  assert.equal(connectorSecretProtection("not a url"), "standard");
  assert.equal(connectorSecretProtection("nora-mail://imap", { imapPassword: "app-password" }), "mail");
  assert.equal(connectorSecretProtection("nora-mail://microsoft", { microsoftCache: { "cache.json": "{}" } }), "mail");
  assert.equal(connectorSecretProtection("nora-mail://microsoft", {}), "standard");
});
