import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCOUNT_ORIGIN, accountAssetPath, shouldRegisterAccountProtocolClient } from "@main/account/assets";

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
});
test("app origin refuses filesystem paths, runtime configuration and foreign origins", () => {
  for (const path of ["/account.js", "/index.html", "/../main/main.js", "/%2e%2e/main/main.js", "/fonts/%2fetc%2fpasswd", "/fonts/%2e%2e/%2e%2e/main/main.js", "/account-config.json"]) {
    assert.equal(accountAssetPath(`${ACCOUNT_ORIGIN}${path}`), null, path);
  }
  for (const url of ["file:///etc/passwd", "https://renderer/account.js", "nora-account://other/account.js", "nora-account://user@renderer/account.js", "invalid"]) {
    assert.equal(accountAssetPath(url), null, url);
  }
});

test("only packaged non-dev builds register the OS account OAuth callback protocol", () => {
  assert.equal(shouldRegisterAccountProtocolClient(true, {}), true);
  assert.equal(shouldRegisterAccountProtocolClient(true, { NORA_DEV_WATCH: "0" }), true);
  assert.equal(shouldRegisterAccountProtocolClient(true, { NORA_DEV_WATCH: "1" }), false);
  assert.equal(shouldRegisterAccountProtocolClient(false, {}), false);
  assert.equal(shouldRegisterAccountProtocolClient(false, { NORA_DEV_WATCH: "1" }), false);
});
