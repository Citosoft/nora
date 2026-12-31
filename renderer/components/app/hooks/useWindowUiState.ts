import { useEffect, useState } from "react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { appRootInitialWindowUiState } from "@/components/app/logic/appRootInitialState";
import { attachScrollActivityObserver } from "@/components/app/logic/scrollbarActivity";
import { applyWindowCornerStyle } from "@/components/app/logic/windowChromeCorners";
import { applyWindowPlatform, usesSubtleDesktopScrollbars } from "@/components/app/logic/windowPlatform";
import type { WindowUiState } from "@/components/app/types";

export function useWindowUiState(initialState: WindowUiState = appRootInitialWindowUiState): WindowUiState {
  const [state, setState] = useState(initialState);

  useEffect(() => {
    let mounted = true;
    const update = (next: WindowUiState): void => {
      if (mounted) setState(next);
    };
    const unsubscribe = noraSystemClient.onWindowStateChanged(update);
    void noraSystemClient.getWindowState().then(update).catch(() => {
      // Keep window controls available even if the initial state request fails.
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    applyWindowCornerStyle(state);
    applyWindowPlatform(state.platform);
  }, [state]);

  const subtleScrollbarsEnabled = usesSubtleDesktopScrollbars(state.platform);

  useEffect(() => {
    if (!subtleScrollbarsEnabled) {
      return;
    }
    return attachScrollActivityObserver();
  }, [subtleScrollbarsEnabled]);

  return state;
}
