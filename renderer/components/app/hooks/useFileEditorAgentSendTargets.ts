import { useMemo } from "react";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useThreadWorkspaceSnapshot } from "@/components/app/hooks/useThreadWorkspaceSnapshot";
import type { FileEditorAgentSendTarget } from "@/components/app/types/fileEditor.types";

/** The workspace's open threads a file selection can be sent to from the editor. */
export function useFileEditorAgentSendTargets(projectId: string | null): FileEditorAgentSendTarget[] {
  const native = useNativeRuntimePorts();
  const threadState = useThreadWorkspaceSnapshot(native.store);
  const nativeWorkspaceId = threadState.boot.workspaces.find((entry) => entry.shellProjectId === projectId)?.id;
  return useMemo(() => threadState.summaries
    .filter((entry) => !entry.conversation.archivedAt && entry.conversation.workspace.projectId === nativeWorkspaceId)
    .map((entry) => ({ id: entry.conversation.id, label: entry.conversation.title })), [threadState.summaries, nativeWorkspaceId]);
}
