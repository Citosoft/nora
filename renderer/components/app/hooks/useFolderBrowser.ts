import { useCallback, useRef, useState } from "react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { FolderBrowserState } from "@/components/app/types/folderBrowser.types";
import type { FolderListing } from "@shared/types/remote-access/workspaces.types";

/** `list` reads one folder and must be stable between renders while it reads from the same computer. */
export function useFolderBrowser(list: (path: string) => Promise<FolderListing>, fallbackError: string): FolderBrowserState {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [filter, setFilter] = useState("");
  /** Only the newest request may answer. */
  const latest = useRef(0);
  const asked = useRef("~");

  const browse = useCallback(async (path: string): Promise<void> => {
    const request = ++latest.current;
    asked.current = path;
    setLoading(true);
    setError(null);
    try {
      const next = await list(path);
      if (latest.current !== request) return;
      setListing(next);
      setFilter("");
    } catch (cause: unknown) {
      if (latest.current === request) setError(readIpcErrorMessage(cause, fallbackError));
    } finally {
      if (latest.current === request) setLoading(false);
    }
  }, [list, fallbackError]);
  const reload = useCallback(() => browse(asked.current), [browse]);
  const reset = useCallback((): void => {
    latest.current += 1;
    setListing(null);
    setLoading(false);
    setError(null);
    setFilter("");
  }, []);

  return { listing, loading, error, showHidden, setShowHidden, filter, setFilter, browse, reload, reset };
}
