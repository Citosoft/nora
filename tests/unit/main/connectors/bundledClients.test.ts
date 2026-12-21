import { availableBundledFamilies, bundledClientFor } from "@main/connectors/bundledClients";
import assert from "node:assert/strict";
import test from "node:test";

const CALENDAR = "https://calendarmcp.googleapis.com/mcp/v1";

test("the build's Google client is supplied only when both its id and secret are present", () => {
  const saved = { id: process.env.NORA_GOOGLE_CLIENT_ID, secret: process.env.NORA_GOOGLE_CLIENT_SECRET };
  try {
    process.env.NORA_GOOGLE_CLIENT_ID = "id.apps.googleusercontent.com";
    delete process.env.NORA_GOOGLE_CLIENT_SECRET;
    assert.equal(bundledClientFor(CALENDAR), null);
    assert.deepEqual(availableBundledFamilies(), []);
    process.env.NORA_GOOGLE_CLIENT_SECRET = " secret ";
    assert.deepEqual(bundledClientFor(CALENDAR), { clientId: "id.apps.googleusercontent.com", clientSecret: "secret" });
    assert.deepEqual(availableBundledFamilies(), ["google"]);
    assert.equal(bundledClientFor("https://mcp.linear.app/mcp"), null);
  } finally {
    for (const [key, value] of [["NORA_GOOGLE_CLIENT_ID", saved.id], ["NORA_GOOGLE_CLIENT_SECRET", saved.secret]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
