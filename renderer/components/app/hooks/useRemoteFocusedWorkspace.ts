import { useSyncExternalStore } from "react";
import type { RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

const ignore = (): (() => void) => () => {};

/** The workspace on screen from another computer; null without one, or once that computer has removed it. */
export function useRemoteFocusedWorkspace(host: RemoteHost | null): NativeWorkspace | null {
  const threads = host?.content?.threads;
  const id = useSyncExternalStore(threads?.subscribe ?? ignore, () => threads?.snapshot().layout.focusedWorkspaceId ?? null);
  return host?.content?.boot.workspaces.find((entry) => entry.id === id) ?? null;
}
