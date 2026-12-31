import {
  buildGitlabPersonalAccessTokensUrl,
  normalizeGitlabHost,
  resolveGitlabHost
} from "@shared/forgeHost";
import assert from "node:assert/strict";
import test from "node:test";

test("normalizeGitlabHost normalizes bare hosts, URLs with schemes, and blank inputs", () => {
  assert.equal(normalizeGitlabHost(""), null);
  assert.equal(normalizeGitlabHost("   "), null);
  assert.equal(normalizeGitlabHost(null), null);
  assert.equal(normalizeGitlabHost("GitLab.com"), "gitlab.com");
  assert.equal(normalizeGitlabHost("https://GitLab.Example.com/team/repo"), "gitlab.example.com");
  assert.equal(normalizeGitlabHost("http://gitlab.local:8443/"), "gitlab.local:8443");
});

test("resolveGitlabHost and buildGitlabPersonalAccessTokensUrl default cleanly to gitlab.com", () => {
  assert.equal(resolveGitlabHost(""), "gitlab.com");
  assert.equal(resolveGitlabHost("https://gitlab.company.com/"), "gitlab.company.com");
  assert.equal(
    buildGitlabPersonalAccessTokensUrl(""),
    "https://gitlab.com/-/user_settings/personal_access_tokens"
  );
  assert.equal(
    buildGitlabPersonalAccessTokensUrl("https://gitlab.company.com/"),
    "https://gitlab.company.com/-/user_settings/personal_access_tokens"
  );
});
