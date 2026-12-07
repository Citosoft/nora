import { useCallback, useEffect, useMemo, useState } from "react";
import { obsidianClient } from "@/components/app/clients/obsidianClient";
import { useOptionalSettingsRuntimeBuildDeps } from "@/components/app/context/appShellBuildContexts";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { MAX_PINNED_NOTES_PER_WORKSPACE, resolveObsidianWorkspaceTarget } from "@shared/obsidian/settings";
import type { ObsidianNoteSummary } from "@shared/types/obsidian/obsidian.types";

const OBSIDIAN_NOTES_CHANGED_EVENT = "nora:obsidian-notes-changed";

export function notifyObsidianNotesChanged(projectId: string): void {
  window.dispatchEvent(new CustomEvent(OBSIDIAN_NOTES_CHANGED_EVENT, { detail: { projectId } }));
}

export function buildNewObsidianNotePath(folder: string | null, title?: string): string {
  const safeBase = (title?.trim() || `Note ${new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "-")}`)
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/^\.+|\.+$/g, "") || "Untitled";
  const fileName = safeBase.toLowerCase().endsWith(".md") ? safeBase : `${safeBase}.md`;
  return folder ? `${folder}/${fileName}` : fileName;
}

export function useObsidianDocuments(projectId: string, options?: { fullVault?: boolean }) {
  const settingsDeps = useOptionalSettingsRuntimeBuildDeps();
  const { boot } = useNativeRuntimePorts();
  const workspaceKey = useMemo(() => {
    if (!projectId) return "";
    const match = boot.workspaces.find((entry) => entry.id === projectId);
    return match?.id ?? projectId;
  }, [boot.workspaces, projectId]);
  const obsidian = settingsDeps?.appSettings.obsidian ?? null;
  const target = obsidian && workspaceKey ? resolveObsidianWorkspaceTarget(obsidian, workspaceKey) : null;
  const fullVault = options?.fullVault === true;

  const [notes, setNotes] = useState<ObsidianNoteSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const client = obsidianClient();
    if (!client || !target || !workspaceKey) {
      setNotes([]);
      setErrorMessage(null);
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await client.listNotes(workspaceKey, {
        ...(fullVault ? { folder: "" } : {})
      });
      setNotes(result.notes);
    } catch (cause) {
      setErrorMessage(readIpcErrorMessage(cause, "Could not load Obsidian notes."));
    } finally {
      setIsLoading(false);
    }
  }, [workspaceKey, target?.vaultId, target?.folder, fullVault]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (!detail?.projectId || detail.projectId === projectId || detail.projectId === workspaceKey) {
        void refresh();
      }
    };
    window.addEventListener(OBSIDIAN_NOTES_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(OBSIDIAN_NOTES_CHANGED_EVENT, onChanged);
  }, [projectId, workspaceKey, refresh]);

  const togglePinNote = useCallback((notePath: string) => {
    if (!settingsDeps || !obsidian || !target || !workspaceKey) return;
    const existing = obsidian.workspaceBindings[workspaceKey];
    const currentPinned = existing?.pinnedNotes ?? [];
    const alreadyPinned = currentPinned.includes(notePath);
    if (!alreadyPinned && currentPinned.length >= MAX_PINNED_NOTES_PER_WORKSPACE) return;

    const nextPinned = alreadyPinned
      ? currentPinned.filter((item) => item !== notePath)
      : [...currentPinned, notePath];

    const nextBindings = { ...obsidian.workspaceBindings };
    const nextVaultId = existing?.vaultId ?? null;
    const nextFolder = existing?.folder ?? null;
    if (!nextVaultId && !nextFolder && nextPinned.length === 0) {
      delete nextBindings[workspaceKey];
    } else {
      nextBindings[workspaceKey] = {
        vaultId: nextVaultId,
        folder: nextFolder,
        pinnedNotes: nextPinned
      };
    }

    const nextPrompted = obsidian.promptedWorkspaceIds.includes(workspaceKey)
      ? obsidian.promptedWorkspaceIds
      : [...obsidian.promptedWorkspaceIds, workspaceKey];

    void settingsDeps.updateObsidian({
      workspaceBindings: nextBindings,
      promptedWorkspaceIds: nextPrompted
    }).catch(settingsDeps.captureError);
  }, [obsidian, workspaceKey, settingsDeps, target]);

  const createNote = useCallback(async (title?: string): Promise<string | null> => {
    const client = obsidianClient();
    if (!client || !target || !workspaceKey) return null;
    const notePath = buildNewObsidianNotePath(target.folder, title);
    const heading = (title?.trim() || notePath.split("/").pop()?.replace(/\.md$/i, "") || "New Note");
    const result = await client.writeNote(workspaceKey, notePath, `# ${heading}\n\n`, { overwrite: false });
    notifyObsidianNotesChanged(workspaceKey);
    return result.path;
  }, [workspaceKey, target]);

  return {
    enabled: Boolean(target),
    workspaceKey,
    target,
    notes,
    isLoading,
    errorMessage,
    refresh,
    togglePinNote,
    createNote
  };
}
