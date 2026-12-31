import {
  readStoredLastSeenAppVersion,
  writeStoredLastSeenAppVersion
} from "@/components/app/logic/appPersistence";
import {
  getBundledReleaseNotes,
  hasReleaseNotesContent,
  shouldShowPostUpdateReleaseNotes
} from "@/components/app/logic/releaseNotes";
import { isExistingInstall } from "@/components/app/logic/firstInstallVersion";
import type { ReleaseNotesState } from "@/components/app/types/releaseNotes.types";
import { APP_VERSION } from "@shared/appMeta";
import { useCallback, useEffect, useState } from "react";

const BUNDLED_RELEASE_NOTES = getBundledReleaseNotes();
const HAS_BUNDLED_RELEASE_NOTES = hasReleaseNotesContent(BUNDLED_RELEASE_NOTES);

/**
 * Automatically shows the bundled changelog once after Nora updates to a newer version.
 * Fresh installs never see it: `recordFirstInstallVersion` saves the current version before onboarding starts.
 */
export function usePostUpdateReleaseNotes(blocked: boolean): ReleaseNotesState {
  const [initialInstallState] = useState(() => ({
    lastSeenVersion: readStoredLastSeenAppVersion(),
    isExistingInstall: isExistingInstall()
  }));
  const [dismissed, setDismissed] = useState(false);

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
