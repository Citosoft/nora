import { useCallback, useState } from "react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { ServerSetupState, ServerSetupView } from "@/components/app/types/serverSetup.types";
import type { ServerSetupRequest } from "@shared/types/remote-access/remoteRuntimes.types";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "./useRemoteRuntimes";

/** Follows one server being added or updated from this window. */
export function useServerSetup(): ServerSetupView {
  const store = useRemoteRuntimesStore();
  const { serverStep } = useRemoteRuntimes();
  const [state, setState] = useState<ServerSetupState>({ status: "idle" });
  const run = useCallback(async (request: ServerSetupRequest) => {
    setState({ status: "working" });
    try {
      const outcome = await store.setUpServer(request);
      switch (outcome.status) {
        case "done": setState({ status: "done", note: outcome.note }); break;
        case "not-installed": setState({ status: "not-installed", target: request.target }); break;
        case "cancelled": setState({ status: "idle" }); break;
      }
      return outcome;
    } catch (cause) {
      setState({ status: "failed", message: readIpcErrorMessage(cause, "The server could not be set up.") });
      return null;
    }
  }, [store]);
  return {
    state, run, step: serverStep ?? "Connecting to the server",
    fail: (message) => setState({ status: "failed", message }),
    cancel: () => { void store.setUpServer({ kind: "cancel" }).catch(() => undefined); },
    reset: () => setState({ status: "idle" })
  };
}
