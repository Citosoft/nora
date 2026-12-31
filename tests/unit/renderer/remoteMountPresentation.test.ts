import { formatRemoteMountTarget } from "@/components/app/logic/remoteMountPresentation";
import type { ActiveRemoteMount } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

function createMount(overrides: Partial<ActiveRemoteMount>): ActiveRemoteMount {
  return { remote: "box:/srv", localMount: null, host: null, user: null, port: null, remotePath: null, ...overrides };
}

test("formatRemoteMountTarget prefers user@host and falls back to the remote spec", () => {
  assert.equal(formatRemoteMountTarget(createMount({ user: "dev", host: "box.local" })), "dev@box.local");
  assert.equal(formatRemoteMountTarget(createMount({})), "box:/srv");
});
