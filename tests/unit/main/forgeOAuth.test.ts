import { getForgeOAuthProviderConfigs, startForgeOAuth } from "@main/forgeOAuth";
import assert from "node:assert/strict";
import test from "node:test";

test("getForgeOAuthProviderConfigs only advertises GitHub OAuth", () => {
  const providers = getForgeOAuthProviderConfigs();
  assert.deepEqual(providers.map((entry) => entry.provider), ["github"]);
});

test("startForgeOAuth rejects GitLab and Vercel without starting legacy OAuth network requests", async (t) => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("unexpected fetch");
  };

  await assert.rejects(
    startForgeOAuth("gitlab"),
    /GitLab does not use OAuth in this app\. Paste a personal access token in Settings → Integrations\./
  );
  await assert.rejects(
    startForgeOAuth("vercel"),
    /Vercel does not use OAuth in this app\. Paste a personal access token in Settings → Integrations\./
  );
  assert.equal(fetchCalls, 0);
});
