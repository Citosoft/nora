import { ACCOUNT_SCHEME, DEV_ACCOUNT_SCHEME, accountAssetPath, accountOrigin } from "@main/account/assets";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { mcpServerLogoUrls } from "@/components/app/logic/mcpServerLogo";
import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";

test("Google MCP gallery and endpoint domains use distinct bundled icons for both themes", () => {
  const products = CONNECTOR_GALLERY.filter((entry) => new URL(entry.url).hostname.endsWith(".googleapis.com"));
  const icons = new Set<string>();
  for (const entry of products) {
    const urls = mcpServerLogoUrls(entry.logo);
    assert.ok(urls);
    assert.equal(urls.light, urls.dark);
    for (const scheme of [ACCOUNT_SCHEME, DEV_ACCOUNT_SCHEME]) {
      const url = new URL(urls.light, accountOrigin(scheme));
      const asset = accountAssetPath(url.href, scheme);
      assert.ok(asset, `${entry.name} must be served at ${url.href}`);
      assert.ok(existsSync(`renderer/${asset}`), asset);
    }
    assert.deepEqual(mcpServerLogoUrls({ kind: "domain", domain: new URL(entry.url).hostname }), urls);
    icons.add(urls.light);
  }
  assert.equal(icons.size, 7);
});
