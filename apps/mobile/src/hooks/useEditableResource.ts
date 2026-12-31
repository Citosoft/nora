import { useCallback, useState } from "react";
import type { EditableResource, EditableResourceOptions } from "@/types/loadState.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { useSessionResource } from "./useSessionResource";

/** A runtime value the user changes in place: the change shows at once and is undone if the computer refuses it. */
export function useEditableResource<T, Change>(session: RuntimeSession | null, options: EditableResourceOptions<T, Change>): EditableResource<T, Change> {
  const { state, refresh, replace } = useSessionResource<T>(session, options.load, { key: options.key, isAffectedBy: options.isAffectedBy });
  const [pending, setPending] = useState<{ change: Change } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saved = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  const { save: send } = options;

  const save = useCallback((change: Change): void => {
    if (!session) return;
    setPending({ change });
    setSaveError(null);
    send(session.client, change).then(replace, (error: unknown) => {
      setSaveError(errorMessage(error));
      refresh();
    }).finally(() => setPending(null));
  }, [refresh, replace, send, session]);

  return {
    value: saved !== null && pending ? options.preview(saved, pending.change) : saved,
    loadError: state.status === "error" && state.stale === null ? state.message : null,
    saveError, saving: pending !== null, save, refresh
  };
}
