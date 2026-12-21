import {
  shouldOpenPersonalWorkspaceIntro,
  shouldOpenAnalyticsConsentDialog,
  shouldRenderLoadingOnboardingDialog
} from "@/components/app/logic/startupDialogVisibility";
import assert from "node:assert/strict";
import test from "node:test";

test("personal workspace introduction waits for Personal and other startup prompts", () => {
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", undefined, false, false), false);
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", "folder", false, false), false);
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", "repository", false, false), false);
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", "personal", false, true), false);
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", "personal", false, false), true);
});

test("Work users can start on Home without the project introduction", () => {
  assert.equal(shouldOpenPersonalWorkspaceIntro("work", "personal", false, false), false);
});

test("dismissed personal workspace introduction never opens again", () => {
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", "personal", true, false), false);
  assert.equal(shouldOpenPersonalWorkspaceIntro("developer", "personal", true, true), false);
});

test("analytics consent stays closed until app settings finish loading", () => {
  assert.equal(shouldOpenAnalyticsConsentDialog(false, "unknown", false), false);
});

test("analytics consent opens only for unresolved consent after onboarding", () => {
  assert.equal(shouldOpenAnalyticsConsentDialog(true, "unknown", false), true);
  assert.equal(shouldOpenAnalyticsConsentDialog(true, "unknown", true), false);
  assert.equal(shouldOpenAnalyticsConsentDialog(true, "granted", false), false);
  assert.equal(shouldOpenAnalyticsConsentDialog(true, "declined", false), false);
});

test("loading onboarding dialog only renders when onboarding is still open", () => {
  assert.equal(shouldRenderLoadingOnboardingDialog(true), true);
  assert.equal(shouldRenderLoadingOnboardingDialog(false), false);
});
