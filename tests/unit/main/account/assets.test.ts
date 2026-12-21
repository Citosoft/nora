import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_ORIGIN, ACCOUNT_SCHEME, DEV_ACCOUNT_SCHEME, accountAssetPath, accountOrigin, resolveAccountScheme } from "@main/account/assets";

test("app origin serves built renderer assets", () => {
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/`), "index.html");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/bundle.js`), "bundle.js");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/bundle.css`), "bundle.css");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/icon.svg`), "icon.svg");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/mark.svg`), null);
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/product-icons/github.svg`), "product-icons/github.svg");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/product-icons/react.dev.png`), "product-icons/react.dev.png");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/brand-icons/grok-bot.png`), "brand-icons/grok-bot.png");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/brand-icons/../main.js`), null);
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/fonts/Inter-Variable.woff2`), "fonts/Inter-Variable.woff2");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/THIRD_PARTY_NOTICES.md`), "THIRD_PARTY_NOTICES.md");
  const devOrigin = accountOrigin(DEV_ACCOUNT_SCHEME);
  assert.equal(accountAssetPath(`${devOrigin}/`, DEV_ACCOUNT_SCHEME), "index.html");
  assert.equal(accountAssetPath(`${devOrigin}/bundle.js`, DEV_ACCOUNT_SCHEME), "bundle.js");
  assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}/bundle.js`, DEV_ACCOUNT_SCHEME), null);
  assert.equal(accountAssetPath(`${devOrigin}/bundle.js`, ACCOUNT_SCHEME), null);
});
test("app origin refuses filesystem paths, runtime configuration and foreign origins", () => {
  for (const path of ["/account.js", "/index.html", "/../main/main.js", "/%2e%2e/main/main.js", "/fonts/%2fetc%2fpasswd", "/fonts/%2e%2e/%2e%2e/main/main.js", "/account-config.json"]) {
    assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}${path}`), null, path);
  }
  for (const url of ["file:///etc/passwd", "https://renderer/account.js", "nora-account://other/account.js", "nora-account://user@renderer/account.js", "invalid"]) {
    assert.equal(accountAssetPath(url), null, url);
  }
});

test("packaged non-dev builds use nora-account and dev builds use nora-account-dev", () => {
  assert.equal(resolveAccountScheme(true, {}), ACCOUNT_SCHEME);
  assert.equal(resolveAccountScheme(true, { NORA_DEV_WATCH: "0" }), ACCOUNT_SCHEME);
  assert.equal(resolveAccountScheme(true, { NORA_DEV_WATCH: "1" }), DEV_ACCOUNT_SCHEME);
  assert.equal(resolveAccountScheme(false, {}), DEV_ACCOUNT_SCHEME);
  assert.equal(resolveAccountScheme(false, { NORA_DEV_WATCH: "1" }), DEV_ACCOUNT_SCHEME);
});
