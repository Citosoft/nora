import {
  hasStoredUiLayout,
  readStoredLastSeenAppVersion,
  readStoredOnboardingCompleted,
  writeStoredLastSeenAppVersion
} from "@/components/app/logic/appPersistence";
import {
  getBundledReleaseNotes,
  hasReleaseNotesContent,
  shouldSeedLastSeenAppVersion,
  shouldShowPostUpdateReleaseNotes
} from "@/components/app/logic/releaseNotes";
import type { ReleaseNotesState } from "@/components/app/types/releaseNotes.types";
import { APP_VERSION } from "@shared/appMeta";
import { useCallback, useEffect, useState } from "react";

const BUNDLED_RELEASE_NOTES = getBundledReleaseNotes();
const HAS_BUNDLED_RELEASE_NOTES = hasReleaseNotesContent(BUNDLED_RELEASE_NOTES);

/**
 * Automatically shows the bundled changelog once after Nora updates to a newer version.
 * Fresh installs quietly record the current version without interrupting onboarding.
 */
export function usePostUpdateReleaseNotes(blocked: boolean): ReleaseNotesState {
  const [initialInstallState] = useState(() => ({
    lastSeenVersion: readStoredLastSeenAppVersion(),
    isExistingInstall: readStoredOnboardingCompleted() || hasStoredUiLayout()
  }));
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (shouldSeedLastSeenAppVersion(initialInstallState)) {
      writeStoredLastSeenAppVersion(APP_VERSION);
    }
  }, [initialInstallState]);

  const shouldOpen = shouldShowPostUpdateReleaseNotes({
    currentVersion: APP_VERSION,
    lastSeenVersion: initialInstallState.lastSeenVersion,
    isExistingInstall: initialInstallState.isExistingInstall,
    dismissed,
    blocked
  });

  useEffect(() => {
    if (shouldOpen && !HAS_BUNDLED_RELEASE_NOTES) {
      writeStoredLastSeenAppVersion(APP_VERSION);
      setDismissed(true);
    }
  }, [shouldOpen]);

  const setOpen = useCallback((nextOpen: boolean): void => {
    if (!nextOpen) {
      writeStoredLastSeenAppVersion(APP_VERSION);
      setDismissed(true);
    }
  }, []);

  const show = useCallback((): void => {
    setDismissed(false);
  }, []);

  return {
    open: shouldOpen && HAS_BUNDLED_RELEASE_NOTES,
    setOpen,
    show,
    notes: BUNDLED_RELEASE_NOTES
  };
}
