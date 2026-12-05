import { useCallback, useEffect, useMemo, useState } from "react";
import { computerUseClient } from "@/components/app/clients/computerUseClient";
import type { ComputerUseBridge, ComputerUsePermissionPane } from "@shared/ipc/types/computerUseGateway.types";
import type { ComputerUseStatus } from "@shared/types/computer-use/computerUse.types";
import type { ComputerUseStatusState } from "@/components/app/types/computerUsePrompts.types";

export function useComputerUseStatus(client: ComputerUseBridge = computerUseClient): ComputerUseStatusState {
  const [status, setStatus] = useState<ComputerUseStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const reply = await client.getStatus();
      if (reply.ok) {
        setStatus(reply.status);
        setError(null);
      } else {
        setError(reply.message);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load Computer Use status.");
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    let active = true;
    const unsubscribe = client.onStatusChanged((next) => {
      if (active) {
        setStatus(next);
        setError(null);
      }
    });
    void refresh();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [client, refresh]);

  const installDriver = useCallback(async () => {
    setError(null);
    const reply = await client.installDriver();
    if (reply.ok) {
      setStatus(reply.status);
      setError(null);
    } else {
      setError(reply.message);
    }
  }, [client]);

  const revokeWindow = useCallback(async (windowId: string) => {
    const reply = await client.revokeWindow(windowId);
    if (reply.ok) {
      setStatus(reply.status);
      setError(null);
    } else {
      setError(reply.message);
    }
  }, [client]);

  const revokeAllWindows = useCallback(async () => {
    const reply = await client.revokeAllWindows();
    if (reply.ok) {
      setStatus(reply.status);
      setError(null);
    } else {
      setError(reply.message);
    }
  }, [client]);

  const openPermissionSettings = useCallback(async (permission: ComputerUsePermissionPane) => {
    const reply = await client.openPermissionSettings(permission);
    if (reply.ok) {
      setStatus(reply.status);
      setError(null);
    } else {
      setError(reply.message);
    }
  }, [client]);

  return useMemo(
    () => ({ status, loading, error, refresh, installDriver, revokeWindow, revokeAllWindows, openPermissionSettings }),
    [status, loading, error, refresh, installDriver, revokeWindow, revokeAllWindows, openPermissionSettings]
  );
}
