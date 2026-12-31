import { describe, expect, it } from "vitest";
import { createHarness, USER_A, USER_B, WEBHOOK_SECRET } from "./fakes/harness";

/** Signs as Clerk does: HMAC-SHA256 of "id.timestamp.body" with the key inside the secret. */
async function event(type: string, id: string, { secret = WEBHOOK_SECRET, sentAt = Date.now() } = {}): Promise<Request> {
  const body = JSON.stringify({ type, object: "event", data: { id, object: "user", deleted: true } });
  const timestamp = Math.floor(sentAt / 1000).toString();
  const bytes = Uint8Array.from(atob(secret.slice("whsec_".length)), (character) => character.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`msg_1.${timestamp}.${body}`)));
  return new Request("https://remote-api.withnora.run/v1/webhooks/clerk", {
    method: "POST", body, headers: { "svix-id": "msg_1", "svix-timestamp": timestamp, "svix-signature": `v1,${btoa(String.fromCharCode(...signature))}` }
  });
}

describe("account events", () => {
  it("ends Nora Plus for a deleted account only, and again without harm", async () => {
    const h = createHarness();
    h.billing.plus.add(USER_A).add(USER_B);
    expect((await h.handle(await event("user.deleted", USER_A))).status).toBe(204);
    expect((await h.handle(await event("user.deleted", USER_A))).status).toBe(204);
    expect([...h.billing.plus]).toEqual([USER_B]);
  });

  it("leaves other events alone", async () => {
    const h = createHarness();
    h.billing.plus.add(USER_A);
    expect((await h.handle(await event("user.updated", USER_A))).status).toBe(204);
    expect(h.billing.plus.has(USER_A)).toBe(true);
  });

  it("refuses a wrong, old or missing signature", async () => {
    const h = createHarness();
    h.billing.plus.add(USER_A);
    const unsigned = new Request("https://remote-api.withnora.run/v1/webhooks/clerk", { method: "POST", body: "{}" });
    const refused = [await event("user.deleted", USER_A, { secret: `whsec_${btoa("some-other-signing-key")}` }),
      await event("user.deleted", USER_A, { sentAt: Date.now() - 60 * 60 * 1000 }), unsigned];
    for (const request of refused) expect((await h.handle(request)).status).toBe(401);
    expect(h.billing.plus.has(USER_A)).toBe(true);
  });

  it("asks to be told again while billing or the secret is unavailable", async () => {
    const h = createHarness();
    h.billing.plus.add(USER_A);
    h.billing.failing = true;
    expect((await h.handle(await event("user.deleted", USER_A))).status).toBeGreaterThanOrEqual(500);
    h.billing.failing = false;
    expect((await h.handle(await event("user.deleted", USER_A))).status).toBe(204);
    expect(h.billing.plus.size).toBe(0);
    expect((await createHarness({ webhookSecretConfigured: false }).handle(await event("user.deleted", USER_A))).status).toBe(500);
  });
});
