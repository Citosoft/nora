import assert from "node:assert/strict";
import test from "node:test";
import {
  getKnownProviderConnection,
  recordKnownProviderConnection,
  resetKnownProviderConnectionsForTests,
  subscribeKnownProviderConnections
} from "@/components/app/logic/providerConnectionStore";

test("records, updates, and clears known provider connections per instance", () => {
  resetKnownProviderConnectionsForTests();
  let notifications = 0;
  const unsubscribe = subscribeKnownProviderConnections(() => { notifications++; });
  try {
    assert.equal(getKnownProviderConnection("claude", "local"), undefined);
    recordKnownProviderConnection("claude", "local", "subscription");
    assert.equal(getKnownProviderConnection("claude", "local"), "subscription");
    assert.equal(getKnownProviderConnection("claude", "work"), undefined);
    assert.equal(notifications, 1);

    // Identical value does not notify again.
    recordKnownProviderConnection("claude", "local", "subscription");
    assert.equal(notifications, 1);

    // Switching connection updates listeners.
    recordKnownProviderConnection("claude", "local", "api");
    assert.equal(getKnownProviderConnection("claude", "local"), "api");
    assert.equal(notifications, 2);

    // Authoritative unknown clears the cached entry.
    recordKnownProviderConnection("claude", "local", "unknown");
    assert.equal(getKnownProviderConnection("claude", "local"), undefined);
    assert.equal(notifications, 3);
  } finally {
    unsubscribe();
    resetKnownProviderConnectionsForTests();
  }
});
