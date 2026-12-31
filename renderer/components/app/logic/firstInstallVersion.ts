import { hasStoredUiLayout, readStoredLastSeenAppVersion, readStoredOnboardingCompleted, writeStoredLastSeenAppVersion } from "@/components/app/logic/appPersistence";
import { shouldSeedLastSeenAppVersion } from "@/components/app/logic/releaseNotes";
import { APP_VERSION } from "@shared/appMeta";

export function isExistingInstall(): boolean {
  return readStoredOnboardingCompleted() || hasStoredUiLayout();
}

/** Must run before the app renders: onboarding and the first saved layout make a fresh install look like one that was updated. */
export function recordFirstInstallVersion(): void {
  if (shouldSeedLastSeenAppVersion({ lastSeenVersion: readStoredLastSeenAppVersion(), isExistingInstall: isExistingInstall() })) {
    writeStoredLastSeenAppVersion(APP_VERSION);
  }
}
