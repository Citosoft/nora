import assert from "node:assert/strict";
import test from "node:test";
import { chatConnector } from "@/components/app/logic/chatConnector";
import { CONNECTOR_ACCESS_ALL } from "@shared/connectors/access";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import { chatConnectorOffers } from "@shared/connectors/chatOffers";
import type { Connector } from "@shared/types/connectors/connectors.types";

test("every gallery service can be offered once by name or id, without model-provided URLs", () => {
  for (const service of CONNECTOR_GALLERY) {
    const offers = chatConnectorOffers(`Connect ${service.name}\nConnect ${service.id}`);
    assert.deepEqual(offers, { body: "", services: [service] });
  }
});

test("renamed accounts match by server, preferring connected accounts and skipping unusable OAuth registrations", () => {
  const github = CONNECTOR_GALLERY.find(service => service.id === "github");
  assert.ok(github);
  const legacy: Connector = { id: "old", name: "Work", serverName: "work", enabled: true, url: github.url.replace(/\/$/, ""),
    auth: { kind: "oauth", customClient: false, signedIn: false }, access: CONNECTOR_ACCESS_ALL, status: "needs-auth", tools: [] };
  assert.equal(chatConnector(github, [legacy], []), undefined);
  const ready: Connector = { ...legacy, id: "ready", auth: { kind: "oauth", customClient: true, signedIn: false } };
  assert.equal(chatConnector(github, [legacy, ready], []), ready);
  const connected: Connector = { ...ready, id: "connected", status: "connected" };
  assert.equal(chatConnector(github, [ready, connected], []), connected);
  assert.equal(chatConnector(github, [{ ...connected, name: "GitHub", url: "https://other.example/mcp" }], []), undefined);
});
