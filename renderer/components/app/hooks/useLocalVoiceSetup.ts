import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { LocalVoiceSetupControl } from "@/components/app/types/localVoiceSetup.types";
import type { LocalVoiceModelId, LocalVoiceSetupStatus } from "@shared/appTypes";
import { useCallback, useEffect, useState } from "react";

/** Install state for one local voice model and its engine runtime. */
export function useLocalVoiceSetup(modelId: LocalVoiceModelId): LocalVoiceSetupControl {
  const [status, setStatus] = useState<LocalVoiceSetupStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isCurrent: () => boolean): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const next = await noraSystemClient.getLocalVoiceSetupStatus(modelId);
      if (isCurrent()) setStatus(next);
    } catch (failure) {
      if (isCurrent()) { setStatus(null); setError(readIpcErrorMessage(failure, "Unable to check the local model.")); }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [modelId]);

  useEffect(() => {
    let current = true;
    setStatus(null);
    void load(() => current);
    return () => { current = false; };
  }, [load]);

  const install = useCallback((): void => {
    setInstalling(true);
    setError(null);
    void noraSystemClient.installLocalVoiceModel(modelId).then(setStatus, (failure: unknown) => {
      setError(readIpcErrorMessage(failure, "Unable to install the local model."));
    }).finally(() => setInstalling(false));
  }, [modelId]);

  return { status, loading, installing, error, refresh: () => void load(() => true), install };
}
