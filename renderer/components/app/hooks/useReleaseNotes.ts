import { getBundledReleaseNotes } from "@/components/app/logic/releaseNotes";
import type { ReleaseNotesState } from "@/components/app/types/releaseNotes.types";
import { useCallback, useState } from "react";

const BUNDLED_RELEASE_NOTES = getBundledReleaseNotes();

/** Controls the bundled changelog dialog (for example from the About dialog). */
export function useReleaseNotes(): ReleaseNotesState {
  const [open, setOpen] = useState(false);

  const show = useCallback((): void => {
    setOpen(true);
  }, []);

  return { open, setOpen, show, notes: BUNDLED_RELEASE_NOTES };
}
