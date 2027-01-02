import { useCallback, useEffect, useRef, useState } from "react";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { FolderListing } from "@shared/types/remote-access/workspaces.types";
import type { FolderBrowserApi } from "@/types/computerProjects.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";

/** Looks through the folders on a computer, starting at home. */
export function useFolderBrowser(session: RuntimeSession): FolderBrowserApi {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Only the newest request may answer. */
  const latest = useRef(0);
  const browse = useCallback((path: string): void => {
    const request = ++latest.current;
    setLoading(true);
    setError(null);
    session.client.workspaces({ kind: "browse", path }).then((response) => {
      if (latest.current !== request) return;
      setLoading(false);
      if (response.kind === "folders") setListing(response.listing);
    }, (cause: unknown) => {
      if (latest.current !== request) return;
      setLoading(false);
      setError(errorMessage(cause));
    });
  }, [session]);
  useEffect(() => { browse("~"); return () => { latest.current += 1; }; }, [browse]);
  return { listing, loading, error, browse };
}
