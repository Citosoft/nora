import assert from "node:assert/strict";
import test from "node:test";
import { parseServerAddress } from "@shared/org-server/serverTokens";

test("server addresses are read the way people type them", () => {
  assert.equal(parseServerAddress("nora.acme.com"), "https://nora.acme.com");
  assert.equal(parseServerAddress("  https://Nora.Acme.com/ "), "https://nora.acme.com");
  assert.equal(parseServerAddress("nora.acme.com:8443"), "https://nora.acme.com:8443");
  assert.equal(parseServerAddress("http://localhost:8787"), "http://localhost:8787");
});

test("server addresses refuse plain http, paths and credentials", () => {
  for (const value of ["http://nora.acme.com", "https://nora.acme.com/teams", "https://nora.acme.com/?a=1", "https://user:pw@nora.acme.com", "ftp://nora.acme.com", "", "not a host"]) {
    assert.equal(parseServerAddress(value), null, value);
  }
});
