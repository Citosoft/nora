import { useMemo } from "react";
import { useNativeConversationPorts } from "./useNativeConversationPorts";
import type { ComposerTagSource } from "@/components/app/types/composerInput.types";

/** Lets the composer of the surrounding thread offer the user's devices, and the models of the computer it runs on. */
export function useComposerTagSource(): ComposerTagSource {
  const { client, workspace, state } = useNativeConversationPorts();
  return useMemo(() => ({ client, workspace: workspace.workspace, providers: state.providers }), [client, workspace.workspace, state.providers]);
}
