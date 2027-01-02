import assert from "node:assert/strict";
import test from "node:test";
import { pair } from "@main/server/pair";
import type { PairOptions } from "@main/types/server/pair.types";
import type { ServerLink, ServerOffer } from "@shared/types/remote-access/serverLink.types";

const CODE = `${"s".repeat(22)}.${"k".repeat(43)}`;
const OFFER: ServerOffer = { protocol: 1, installationId: "install-1111111111111111", name: "vps-1", port: 47900, runtimeVersion: "1.0.0" };
const LINK: ServerLink = { protocol: 1, ownerId: "owner", issuer: "https://clerk.example.com", role: { id: "developer" },
  registration: { connectorToken: "tunnel credential", runtime: { installationId: OFFER.installationId, name: "vps-1", environment: "server",
    hostname: "box.remote.example.com", tunnelId: "tunnel", registeredAt: "2026-12-01T00:00:00.000Z" } } };
const refusal = (status: number, code: string, message: string): Response => Response.json({ error: { code, message } }, { status });

/** Answers each request with the next reply; an Error stands for a lost connection. */
function fixture(...replies: (Response | Error)[]) {
  const events: string[] = [];
  const options: PairOptions = {
    service: "https://accounts.example.com", code: `${CODE}\n`, offer: async () => OFFER, wait: async () => undefined,
    link: async (link) => { events.push(`link ${link.ownerId}`); },
    fetch: async (url, { body }) => {
      events.push(url.pathname);
      assert.equal((JSON.parse(body) as { code: string }).code, CODE);
      const reply = replies.shift();
      if (!reply) throw new Error("unexpected request");
      if (reply instanceof Error) throw reply;
      return reply;
    }
  };
  return { events, options };
}
const REDEEM = "/v1/server-setups/redeem";
const REPORT = "/v1/server-setups/report";

test("a server joins the account that made the code, then says so", async () => {
  const { events, options } = fixture(Response.json({ link: LINK }), Response.json({ received: true }));
  assert.deepEqual(await pair(options), { name: "vps-1" });
  assert.deepEqual(events, [REDEEM, "link owner", REPORT]);
});

test("lost answers are asked for again, but a refused code is not", async () => {
  const lost = fixture(new Error("reset"), refusal(502, "upstream", "Try again."), Response.json({ link: LINK }), Response.json({ received: true }));
  await pair(lost.options);
  assert.deepEqual(lost.events, [REDEEM, REDEEM, REDEEM, "link owner", REPORT]);

  const refused = fixture(refusal(403, "forbidden", "This setup code is no longer valid."));
  await assert.rejects(pair(refused.options), /no longer valid/);
  assert.deepEqual(refused.events, [REDEEM]);
});

test("a server that joined has joined, whether or not it could say so", async () => {
  const { options } = fixture(Response.json({ link: LINK }), ...Array.from({ length: 4 }, () => new Error("offline")));
  assert.deepEqual(await pair(options), { name: "vps-1" });
});

test("the code is sent nowhere unencrypted", async () => {
  const { events, options } = fixture();
  await assert.rejects(pair({ ...options, service: "http://accounts.example.com" }), /https/);
  await assert.rejects(pair({ ...options, code: "not a code" }), /not a setup code/);
  assert.deepEqual(events, []);
});
