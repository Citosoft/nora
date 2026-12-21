import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { buildInviteAppLink, buildInviteLink, parseInviteLink } from "@shared/org-server/inviteLinks";
import assert from "node:assert/strict";
import test from "node:test";

const ORG_ID = "org_aaaaaaaaaaaaaaaaaaaa";
const CODE = "c".repeat(32);

test("Nora Cloud invites are links on the Nora Cloud server", () => {
  const invite = { server: NORA_CLOUD_ORG_SERVER_URL, orgId: ORG_ID, code: CODE };
  assert.equal(buildInviteLink(invite), `https://teams.withnora.run/join/${ORG_ID}/${CODE}`);
  assert.equal(buildInviteAppLink(invite), `nora://join/${ORG_ID}/${CODE}`);
  assert.deepEqual(parseInviteLink(buildInviteLink(invite)), invite);
  assert.deepEqual(parseInviteLink(buildInviteAppLink(invite)), invite);
});

test("self-hosted invites use their own server address", () => {
  const invite = { server: "https://nora.acme.com", orgId: ORG_ID, code: CODE };
  assert.equal(buildInviteLink(invite), `https://nora.acme.com/join/${ORG_ID}/${CODE}`);
  assert.equal(buildInviteAppLink(invite), `nora://join/${ORG_ID}/${CODE}?server=https%3A%2F%2Fnora.acme.com`);
  assert.deepEqual(parseInviteLink(buildInviteLink(invite)), invite);
  assert.deepEqual(parseInviteLink(buildInviteAppLink(invite)), invite);
});

test("rejects links that are not valid invites", () => {
  for (const value of [
    `http://nora.acme.com/join/${ORG_ID}/${CODE}`,
    `https://teams.withnora.run/join/${ORG_ID}`,
    `https://teams.withnora.run/join/${ORG_ID}/${CODE}?x=1`,
    `https://teams.withnora.run/join/${ORG_ID}/${CODE}#x`,
    `https://teams.withnora.run/other/${ORG_ID}/${CODE}`,
    `nora://join/${ORG_ID}/${CODE}?server=http%3A%2F%2Fnora.acme.com`,
    `nora://join/not-an-org/${CODE}`
  ]) {
    assert.equal(parseInviteLink(value), null, value);
  }
});
