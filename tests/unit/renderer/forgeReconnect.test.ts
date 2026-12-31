import { GITLAB_TOKEN_SETTING, VERCEL_TOKEN_SETTING } from "@/components/app/constants/integrationsSettings";
import { runForgeReconnectAction } from "@/components/app/logic/forgeReconnect";
import type { SettingsGroup } from "@/components/app/types/settings.types";
import assert from "node:assert/strict";
import test from "node:test";

test("runForgeReconnectAction routes GitLab reconnect to Settings → Integrations → GitLab Token without starting OAuth", async () => {
  const opened: Array<{ group?: SettingsGroup; title?: string }> = [];
  let githubOAuthCalls = 0;

  await runForgeReconnectAction("gitlab", {
    startGithubOAuth: async () => {
      githubOAuthCalls += 1;
    },
    openSettingsPage: (group, title) => {
      opened.push({ group, title });
    }
  });

  assert.equal(githubOAuthCalls, 0);
  assert.deepEqual(opened, [{ group: GITLAB_TOKEN_SETTING.group, title: GITLAB_TOKEN_SETTING.title }]);
});

test("runForgeReconnectAction routes Vercel reconnect to Settings → Integrations → Vercel Token", async () => {
  const opened: Array<{ group?: SettingsGroup; title?: string }> = [];
  let githubOAuthCalls = 0;

  await runForgeReconnectAction("vercel", {
    startGithubOAuth: async () => {
      githubOAuthCalls += 1;
    },
    openSettingsPage: (group, title) => {
      opened.push({ group, title });
    }
  });

  assert.equal(githubOAuthCalls, 0);
  assert.deepEqual(opened, [{ group: VERCEL_TOKEN_SETTING.group, title: VERCEL_TOKEN_SETTING.title }]);
});

test("runForgeReconnectAction still starts GitHub OAuth for GitHub reconnect", async () => {
  const opened: Array<{ group?: SettingsGroup; title?: string }> = [];
  let githubOAuthCalls = 0;

  await runForgeReconnectAction("github", {
    startGithubOAuth: async () => {
      githubOAuthCalls += 1;
    },
    openSettingsPage: (group, title) => {
      opened.push({ group, title });
    }
  });

  assert.equal(githubOAuthCalls, 1);
  assert.deepEqual(opened, []);
});
