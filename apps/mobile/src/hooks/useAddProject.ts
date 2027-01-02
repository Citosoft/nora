import { useEffect, useRef, useState } from "react";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { AddProjectApi } from "@/types/computerProjects.types";
import { cloneOnComputer } from "@shared/remote-access/client/cloneOnComputer";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";

/** Where clones go: the home folder of the account Nora runs in, the one place sure to exist. */
const HOME = "~";

/** Adds a project on a computer, from a folder there or by cloning one. Each resolves with whether it was added. */
export function useAddProject(session: RuntimeSession, onAdded: () => void): AddProjectApi {
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cloning, setCloning] = useState(false);
  const clone = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const run = async (starting: string, add: () => Promise<void>): Promise<boolean> => {
    setError(null);
    setProgress(starting);
    try {
      await add();
      if (mounted.current) onAdded();
      return true;
    } catch (cause) {
      if (!clone.current?.signal.aborted) setError(errorMessage(cause));
      return false;
    } finally {
      clone.current = null;
      setCloning(false);
      setCancelling(false);
      setProgress(null);
    }
  };
  return {
    progress, cloning, cancelling, error,
    addFolder: (path) => run("Adding the folder…", async () => { await session.client.workspaces({ kind: "add", path }); }),
    clone(repository) {
      const controller = new AbortController();
      clone.current = controller;
      setCloning(true);
      return run("Starting…", async () => {
        await cloneOnComputer({ send: (request) => session.client.workspaces(request), repository, parentPath: HOME, signal: controller.signal, onProgress: setProgress,
          wait: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)) });
      });
    },
    cancelClone() { clone.current?.abort(); setCancelling(true); }
  };
}
