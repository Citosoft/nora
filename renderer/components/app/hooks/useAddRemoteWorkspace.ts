import { useCallback, useEffect, useRef, useState } from "react";
import { useFolderBrowser } from "@/components/app/hooks/useFolderBrowser";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { cloneOnComputer } from "@/components/app/logic/remote-runtimes/cloneOnComputer";
import type { AddRemoteWorkspaceState, AddWorkspaceSource } from "@/components/app/types/remoteRuntimes.types";

/** Adds a workspace on another computer, from a folder there or by cloning into one, then opens it. */
export function useAddRemoteWorkspace(runtimeId: string, onAdded: () => void): AddRemoteWorkspaceState {
  const store = useRemoteRuntimesStore();
  const [source, setSource] = useState<AddWorkspaceSource>("folder");
  const [repository, setRepository] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clone = useRef<AbortController | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const list = useCallback(async (path: string) => {
    const response = await store.workspaces(runtimeId, { kind: "browse", path });
    if (response.kind !== "folders") throw new Error("That computer returned an unexpected answer.");
    return response.listing;
  }, [store, runtimeId]);
  const browser = useFolderBrowser(list, "The folders on that computer could not be read.");
  const { browse } = browser;
  useEffect(() => { void browse("~"); }, [browse]);

  const run = async (starting: string, add: () => Promise<string>): Promise<void> => {
    setError(null);
    setProgress(starting);
    try {
      await store.openAdded(runtimeId, await add());
      onAdded();
    } catch (cause: unknown) {
      if (!clone.current?.signal.aborted) setError(readIpcErrorMessage(cause, "The workspace could not be added."));
    } finally {
      clone.current = null;
      setCancelling(false);
      setProgress(null);
    }
  };

  return {
    source, repository, browser, progress, error, cancelling,
    chooseSource(next) { setSource(next); setError(null); },
    setRepository,
    addFolder: (path) => run("Adding the folder…", async () => {
      const response = await store.workspaces(runtimeId, { kind: "add", path });
      if (response.kind !== "added") throw new Error("That computer returned an unexpected answer.");
      return response.workspaceId;
    }),
    cloneInto(parentPath) {
      const controller = new AbortController();
      clone.current = controller;
      return run("Starting…", () => cloneOnComputer({ send: (request) => store.workspaces(runtimeId, request), repository: repository.trim(), parentPath,
        signal: controller.signal, onProgress: setProgress, wait: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)) }));
    },
    cancelClone() { clone.current?.abort(); setCancelling(true); }
  };
}
